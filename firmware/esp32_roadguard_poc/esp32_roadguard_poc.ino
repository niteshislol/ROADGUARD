/*
 * ROADGUARD AI — ESP32 Bench Demonstrator Firmware (PoC)
 * Team Robosapiens: Antra Singh & Nitesh Kumar Sahu
 *
 * NOTE: Designed for a safe tabletop / toy-vehicle bench demonstrator ONLY.
 * Real roadside deployment requires structural, electrical, weatherproofing,
 * and road-authority / panchayat engineering approvals.
 *
 * Logic mirrors backend/app/services/risk_engine.py and alert_engine.py:
 *   R = 0.30*S + 0.25*G + 0.15*V + 0.15*P + 0.15*H
 */

#include <Arduino.h>

// -------- Pin Map (ESP32 DevKit v1, conceptual bench wiring) --------
constexpr int PIN_GATE_A       = 32; // IR break-beam sensor A (active LOW)
constexpr int PIN_GATE_B       = 33; // IR break-beam sensor B (active LOW)
constexpr int PIN_PIR          = 27; // PIR motion sensor (vulnerable user proxy)
constexpr int PIN_LDR          = 34; // LDR voltage divider (ADC1)
constexpr int PIN_STROBE       = 25; // Low-voltage LED strobe driver (MOSFET/relay)
constexpr int PIN_BUZZER       = 26; // Low-voltage piezo buzzer (rate-limited)
constexpr int PIN_STATUS_LED   = 2;  // Onboard heartbeat LED

// -------- Configurable Bench Parameters (Prototype Assumptions) --------
constexpr float GATE_DISTANCE_M       = 0.30f;  // Tabletop track spacing (10.0m concept on real road)
constexpr float SPEED_LIMIT_KMH       = 40.0f;  // Scaled demo segment limit
constexpr float GEOMETRY_RISK_G       = 60.0f;  // village_crossing = 60
constexpr int   NEAR_MISS_COUNT       = 2;      // Configured demo window history
constexpr int   HISTORY_NORM_COUNT    = 3;
constexpr unsigned long GATE_TIMEOUT_MS       = 5000UL;
constexpr unsigned long BUZZER_COOLDOWN_MS    = 45000UL;
constexpr unsigned long MAX_BUZZER_BURST_MS   = 2100UL; // Attentive, < 5s
constexpr int   OFFLINE_QUEUE_CAP     = 16;

// -------- State --------
volatile unsigned long gateATimeUs = 0;
volatile unsigned long gateBTimeUs = 0;
volatile bool gateATriggered       = false;
volatile bool gateBTriggered       = false;
unsigned long lastBuzzerMs         = 0;
bool wifiOnline                    = false; // Simulated connectivity flag

struct QueuedAlert {
  unsigned long timestampMs;
  float speedKmh;
  float riskScore;
  int level;
};

QueuedAlert outbox[OFFLINE_QUEUE_CAP];
int outboxCount = 0;

// -------- Helpers --------
float clampf(float v, float lo, float hi) {
  if (v < lo) return lo;
  if (v > hi) return hi;
  return v;
}

float calculateRiskScore(float speedKmh, float visibilityPct, bool vruPresent, int nearMisses) {
  float s = clampf((((speedKmh / SPEED_LIMIT_KMH) - 1.0f) / 0.5f) * 100.0f, 0.0f, 100.0f);
  float g = clampf(GEOMETRY_RISK_G, 0.0f, 100.0f);
  float v = clampf(100.0f - visibilityPct, 0.0f, 100.0f);
  float p = vruPresent ? 100.0f : 0.0f;
  float h = clampf((static_cast<float>(nearMisses) / HISTORY_NORM_COUNT) * 100.0f, 0.0f, 100.0f);

  float total = 0.30f * s + 0.25f * g + 0.15f * v + 0.15f * p + 0.15f * h;
  return roundf(clampf(total, 0.0f, 100.0f) * 10.0f) / 10.0f;
}

void enqueueOffline(float speedKmh, float score, int level) {
  if (outboxCount >= OFFLINE_QUEUE_CAP) {
    // Ring-shift oldest entry out
    for (int i = 1; i < OFFLINE_QUEUE_CAP; ++i) outbox[i - 1] = outbox[i];
    outboxCount = OFFLINE_QUEUE_CAP - 1;
  }
  outbox[outboxCount++] = { millis(), speedKmh, score, level };
  Serial.printf("[OUTBOX] Queued L%d event (count=%d): %.1f km/h, score %.1f\n",
                level, outboxCount, speedKmh, score);
}

void pulseBuzzerAttentive() {
  unsigned long now = millis();
  if (lastBuzzerMs != 0 && (now - lastBuzzerMs) < BUZZER_COOLDOWN_MS) {
    Serial.println("[BUZZER] Suppressed — cooldown active.");
    return;
  }
  lastBuzzerMs = now;
  // Short gentle pulses (total <= 2.1s, well under 5s)
  for (int i = 0; i < 3; ++i) {
    digitalWrite(PIN_BUZZER, HIGH);
    delay(250);
    digitalWrite(PIN_BUZZER, LOW);
    delay(200);
  }
}

void IRAM_ATTR onGateA() {
  if (!gateATriggered) {
    gateATimeUs = micros();
    gateATriggered = true;
  }
}

void IRAM_ATTR onGateB() {
  if (gateATriggered && !gateBTriggered) {
    gateBTimeUs = micros();
    gateBTriggered = true;
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_GATE_A, INPUT_PULLUP);
  pinMode(PIN_GATE_B, INPUT_PULLUP);
  pinMode(PIN_PIR, INPUT);
  pinMode(PIN_STROBE, OUTPUT);
  pinMode(PIN_BUZZER, OUTPUT);
  pinMode(PIN_STATUS_LED, OUTPUT);

  digitalWrite(PIN_STROBE, LOW);
  digitalWrite(PIN_BUZZER, LOW);

  attachInterrupt(digitalPinToInterrupt(PIN_GATE_A), onGateA, FALLING);
  attachInterrupt(digitalPinToInterrupt(PIN_GATE_B), onGateB, FALLING);

  Serial.println("ROADGUARD AI ESP32 Bench PoC Ready (synthetic/tabletop track only).");
}

void loop() {
  // Handle Gate A timeout (fail-safe: never invent a speed reading)
  if (gateATriggered && !gateBTriggered && (micros() - gateATimeUs) > (GATE_TIMEOUT_MS * 1000UL)) {
    gateATriggered = false;
    Serial.println("[FAIL-SAFE] Gate B timeout — displaying static CAUTION (no speed fabricated).");
    digitalWrite(PIN_STROBE, LOW);
    return;
  }

  if (gateATriggered && gateBTriggered) {
    noInterrupts();
    unsigned long elapsedUs = gateBTimeUs - gateATimeUs;
    gateATriggered = false;
    gateBTriggered = false;
    interrupts();

    if (elapsedUs == 0) return;

    float elapsedSec = elapsedUs / 1000000.0f;
    float speedKmh = (GATE_DISTANCE_M / elapsedSec) * 3.6f;

    int ldrRaw = analogRead(PIN_LDR);               // 0..4095
    float visibilityPct = clampf((ldrRaw / 4095.0f) * 100.0f, 0.0f, 100.0f);
    bool vruPresent = (digitalRead(PIN_PIR) == HIGH);

    float score = calculateRiskScore(speedKmh, visibilityPct, vruPresent, NEAR_MISS_COUNT);
    bool extremeSpeed = (speedKmh / SPEED_LIMIT_KMH) >= 1.5f;

    int level = 0;
    if (score >= 70.0f) level = 2;
    else if (score >= 40.0f) level = 1;
    if (extremeSpeed) level = 3; // Additive Level 3

    Serial.printf("[EVENT] speed=%.1f km/h (dt=%.1f ms) vis=%.0f%% vru=%d score=%.1f -> L%d\n",
                  speedKmh, elapsedSec * 1000.0f, visibilityPct, vruPresent, score, level);

    if (level >= 2) {
      Serial.println("[BOARD] DANGER AHEAD");
      digitalWrite(PIN_STROBE, HIGH);
      pulseBuzzerAttentive();
      delay(1500);
      digitalWrite(PIN_STROBE, LOW);
    } else if (level == 1) {
      Serial.println("[BOARD] SLOW DOWN");
    } else {
      Serial.println("[BOARD] SAFE");
    }

    if (level == 3) {
      if (wifiOnline) {
        Serial.println("[NET] Simulated L3 alert forwarded to Admin Panel.");
      } else {
        enqueueOffline(speedKmh, score, level);
      }
    }
  }

  delay(20);
}
