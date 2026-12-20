# Bench Demonstrator Wiring & Circuit Concept

> **Scope Notice:** This pinout is for a **low-voltage tabletop / toy-vehicle PoC demonstrator** powered by USB or a protected 12V bench battery. It is not a certified public-road electrical schematic.

```mermaid
flowchart LR
  subgraph Power["Off-Grid Power Concept"]
    SP["Solar Panel (20W-40W, 12V)"] --> CC["MPPT / Charge Controller"]
    CC --> BAT["LiFePO4 12.8V Battery"]
    BAT --> BUCK["Buck Converter (12V -> 5V/3.3V)"]
  end

  subgraph Inputs["Sensors (No Camera / No ANPR)"]
    GA["IR Break-Beam Gate A"] -->|"GPIO 32 (active LOW)"| MCU
    GB["IR Break-Beam Gate B"] -->|"GPIO 33 (active LOW)"| MCU
    PIR["PIR Motion Sensor"] -->|"GPIO 27"| MCU
    LDR["LDR Voltage Divider"] -->|"GPIO 34 (ADC1)"| MCU
  end

  MCU["ESP32 DevKit v1 (Edge Decision Engine)"]
  BUCK --> MCU

  subgraph Outputs["Local Actuators"]
    MCU -->|"SPI / HUB75 Driver"| LED["P10 LED Matrix Board"]
    MCU -->|"GPIO 25 + MOSFET"| STR["Amber Strobe Beacon"]
    MCU -->|"GPIO 26 + Transistor"| BUZ["Low-Voltage Piezo Buzzer"]
  end
```

## ESP32 GPIO Pin Table
| Component | ESP32 Pin | Notes |
|---|---|---|
| IR Break-Beam Gate A | `GPIO 32` | `INPUT_PULLUP`, falling-edge interrupt |
| IR Break-Beam Gate B | `GPIO 33` | `INPUT_PULLUP`, close speed pair |
| PIR Motion Sensor | `GPIO 27` | Digital HIGH when motion in conflict zone |
| LDR Ambient Light Sensor | `GPIO 34` | `ADC1` input via 10 kΩ divider |
| Amber Strobe Beacon | `GPIO 25` | Drive via logic-level N-MOSFET |
| Piezo Buzzer | `GPIO 26` | Rate-limited (`45s` cooldown, `< 2.5s` burst) |
| P10 LED Matrix | `HUB75 / SPI` | External regulated 5V supply sharing common GND |
| Onboard Status LED | `GPIO 2` | Heartbeat indicator |

## Bench Safety Checklist
- Keep all bench test rails ≤ 12 V DC fused.
- Common ground between ESP32, buck converter, and LED panel supply.
- Never wire inductive loads (relay/horn) directly to ESP32 GPIOs.
- Separate the close Gate A/B speed pair from any downstream `100–150 m` response-check point.
