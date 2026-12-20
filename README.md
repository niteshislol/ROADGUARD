# ROADGUARD AI

**Team Robosapiens** — *Antra Singh & Nitesh Kumar Sahu*  
An offline-capable, solar-powered rural-road safety **proof of concept (PoC)** combining a live 3D simulation command centre, FastAPI + SQLite backend, and companion ESP32 bench-demonstrator firmware.

> **SYNTHETIC / DEMO DATA DISCLOSURE**  
> All telemetry, traffic events, map coordinates, alert deliveries, vehicle demo tags (`DEMO-XX-XXXX`), outbox receipts, and Evidence Mode cohorts in this repository are **SYNTHETIC / DEMO DATA** generated for software demonstration.  
> - No live roadside sensors, real SMS/Telegram gateways, or public-road deployments exist.  
> - No real ANPR, cameras, or personal data collection are included.  
> - The 3D Hardware Lab model and wiring diagram are conceptual visualisations — **not** certified engineering CAD or approved roadside blueprints.  
> - All risk-score weights and thresholds are editable prototype assumptions, **not** scientifically validated crash probabilities.

---

## 1. Theme and Problem

**Theme:** Safer Speeds on Rural Roads and Highways.

**Clear Problem Definition:**  
On rural link roads and highway village crossings, drivers routinely encounter sudden speed-limit drops, blind curves, fog/low-visibility stretches, cattle, and pedestrian footfall without active warning. Static painted signboards lose attention over time, cellular connectivity is intermittent, and local road authorities lack objective speed evidence to prioritise permanent road-calming upgrades (rumble strips, lighting, sightline clearance) *before* a crash happens.

---

## 2. Solution Overview

**What it does:**  
ROADGUARD AI demonstrates a **4-stage closed loop**:
1. **Warn** — Measures approaching speed across a close Gate A / Gate B optical pair (`speed_kmh = distance_m / elapsed_s * 3.6`) and flashes a segment-specific advisory (`SLOW DOWN`) on a solar-powered P10 LED board.
2. **Force Attention** — Activates a high-conspicuity amber strobe and rate-limited gentle buzzer (`45s` cooldown, quiet hours) when risk reaches `≥ 70`, OR when a separate downstream response-check sensor (`100–150 m` past the sign) sees the driver ignored the advisory.
3. **Escalate Offline-Safe** — Triggers an **additive Level 3** patrol notification on extreme speed (`≥ 1.5×` limit) or repeated Level 2 alarms while keeping Level 2 roadside warnings active. Queues notifications in a store-and-forward **offline outbox** when connectivity drops.
4. **Fix Permanently** — Converts repeated risks into planning-only **Work Orders** (rumble strips, lighting, chevron/vegetation clearance) and compares synthetic Baseline vs Warnings-ON speeds in **Evidence Mode**.

**Who uses it:**
- **Drivers** approaching rural crossings/blind curves (roadside LED board + strobe + buzzer).
- **Patrol / Panchayat Admin** (Admin Panel receiving live simulated Level 3 escalations).
- **Road Authority / PWD Engineers** (Work Orders & Evidence Mode planning workflow — does not authorise construction).

---

## 3. How It Works

### Architecture & Runtime Topology
```text
Approaching Vehicle
  -> Close Gate A / Gate B optical pair (speed = distance / elapsed_s * 3.6)
  -> ESP32 Edge Risk Engine (R = 0.30*S + 0.25*G + 0.15*V + 0.15*P + 0.15*H)
  -> Local P10 LED Board + Strobe Beacon + Rate-Limited Buzzer
  -> Separate Downstream Response-Check (+100–150 m past sign)
  -> Local SQLite + FastAPI Backend -> Admin Panel / Offline Outbox / Work Orders / Evidence Mode
```

- **Full architecture diagram:** [`docs/architecture.md`](docs/architecture.md)
- **Risk formula & worked example (`82.0 HIGH RISK`):** [`docs/risk-scoring-methodology.md`](docs/risk-scoring-methodology.md)
- **Hardware circuit / GPIO wiring diagram:** [`hardware/wiring-diagram.md`](hardware/wiring-diagram.md)
- **ESP32 bench firmware:** [`firmware/esp32_roadguard_poc/esp32_roadguard_poc.ino`](firmware/esp32_roadguard_poc/esp32_roadguard_poc.ino)

### Interactive Website Modules
- **Landing Page (`#/`)** — Cursor-reactive 3D solar unit, problem/solution summary, **`Start 2-Min Tutorial`** automated walkthrough.
- **Overview (`#/overview`)** — Calm 4-KPI snapshot, 4-step loop, top priority crossing, ranked roads, latest 5 events.
- **Live 3D Simulation (`#/simulation`)** — Unified demo studio with 6 scenario presets, interactive Three.js diorama (Day/Night, Exploded ESP32 + LiFePO4 view, camera presets, Gate A/B trip flash, proper rolling alloy tires, rumble strips, gentle Web Audio chime & vibration), `2D Track` fallback, and weighted `S/G/V/P/H` breakdown.
- **Admin Panel (`#/admin`)** — Live Level 3 notification feed showing synthetic demo vehicle profile (name, `DEMO-XX-XXXX` tag, colour swatch, speed vs limit, risk score, simulated delivery receipt, acknowledge action).
- **Road Network Map (`#/map`)** — OpenStreetMap pins with automatic **offline SVG schematic** fallback.
- **Work Orders (`#/work-orders`)** — Rule-based planning drafts (`Draft` → `Awaiting Authority Review` → `Approved for Planning` → `Completed` / `Rejected`).
- **Evidence Mode (`#/evidence`)** — Synthetic Baseline vs Intervention mean, median, P85, `%` change formula, CSV export, print-friendly report.
- *(Additional reviewer routes kept in the codebase: `#/segments`, `#/events`, `#/device-health`, `#/settings`.)*

---

## 4. Setup and Run

### Prerequisites
- **Python 3.11+** (tested on Python 3.15.2)
- **Node.js 20+** and **npm 10+** (tested on Node v26.13.0 / npm 11.20.0)

### Software Setup (macOS / Linux)
```bash
# 1. Backend
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload

# 2. Frontend (new terminal)
cd frontend
npm install
npm run dev
```
Or launch both after initial install:
```bash
chmod +x scripts/dev.sh scripts/reset_demo.sh
./scripts/dev.sh
```

### Software Setup (Windows PowerShell)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload

# New terminal
cd frontend
npm install
npm run dev
```

### Optional Docker Compose
```bash
docker compose up --build
```

- **Command Centre & Landing:** `http://localhost:5173`
- **Interactive API Docs (Swagger):** `http://127.0.0.1:8000/docs`
- **Reset Synthetic Demo Data:** `./scripts/reset_demo.sh` (or `backend/.venv/bin/python scripts/seed_demo.py --reset`)

### Hardware Bench Demonstrator Setup
1. Open [`firmware/esp32_roadguard_poc/esp32_roadguard_poc.ino`](firmware/esp32_roadguard_poc/esp32_roadguard_poc.ino) in Arduino IDE (board: *ESP32 Dev Module*).
2. Follow the safe low-voltage pinout in [`hardware/wiring-diagram.md`](hardware/wiring-diagram.md) on a tabletop track.
3. Keep `Serial Monitor` at `115200` baud and test with a toy vehicle crossing Gate A and Gate B.

---

## 5. Data or Components

### Sample Datasets (Synthetic Only)
- [`data/sample_events.json`](data/sample_events.json) — Worked example (`78 vs 40 km/h → 82.0 HIGH RISK`) and 6 illustrative demo segments.
- [`data/sample_evidence_cohorts.json`](data/sample_evidence_cohorts.json) — Synthetic Baseline (warnings OFF) vs Intervention (warnings ON) speed sample cohorts (`60 vs 60` passes total).
- Deterministic database seeding in [`backend/app/db/seed.py`](backend/app/db/seed.py) (`synthetic=True` on every record).

### Hardware Bench Components & Indicative Cost
See full table in [`hardware/bom-and-cost.md`](hardware/bom-and-cost.md):
- ESP32 DevKit v1, 2× IR break-beam gates, HC-SR501 PIR, LDR, P10 LED matrix, amber strobe, piezo buzzer + MOSFET driver, 20W solar panel + bracket, charge controller + 12.8V LiFePO4 battery, 12V→5V buck converter, IP65 demo enclosure, fasteners.
- **Estimated Bench PoC Total:** **~₹6,100 (~$73 USD)** *(indicative retail estimate; field-certified highway hardware costs more).*

---

## 6. Results

### Automated Software Verification
| Suite | Command | Result |
|---|---|---|
| Backend unit & API tests | `cd backend && .venv/bin/pytest -v` | **`20 passed, 1 warning in 0.87s`** (covers `82.0` worked example, `39.9/40/69.9/70` boundaries, `1.5×` extreme speed, ignored second gate, repeat L2 escalation, additive L3, cooldown + naive SQLite timestamp regression, quiet hours, sensor fault `CAUTION`, offline outbox queue/replay, P85 stats, `422`/`404`, CSV exports, reset) |
| Frontend TypeScript + Vitest | `cd frontend && npm run typecheck && npm run test` | **`0 TS errors`, `3 test files, 6 passed`** (`format`, `feedback` safety guards, `AppShell`) |
| Production bundle | `cd frontend && npm run build` | **`0 errors`, clean code-split Vite 8 build (`~0.85s`)** |
| Browser QA (`1440×900`) | Live verification on `http://127.0.0.1:5173/` | **`0` console errors** across Landing, Overview, Live 3D Simulation, Admin Panel, Map SVG fallback, Work Orders, Evidence Mode, and automated 2-Min Tutorial |

### Representative Synthetic Numbers
- **Worked example (`Kaveri Village Crossing`):** `78 km/h` vs `40 km/h` limit, visibility `20%`, pedestrian present, `2` near-misses → **`82.0 / 100 (HIGH RISK, L3 Escalation + L2 alarm active)`**.
- **Evidence Mode aggregate (synthetic cohorts, `60 vs 60` passes):** Mean `59.3 → 42.0 km/h` (`-29.14%`), Median `58.5 → 42.0 km/h` (`-28.21%`), P85 `66.0 → 46.1 km/h` (`-30.08%`). *(Software demo figures only — NOT measured field reductions.)*

### Where It Fails / Known Limitations
- **No field validation yet:** All detections, coordinates, vehicle profiles, alert deliveries, and Evidence Mode numbers are synthetic.
- **Tabletop optical gates ≠ highway radar:** IR break-beams work for controlled bench demos; real multi-lane rural highways require weather-tolerant radar/inductive loops and occlusion handling.
- **Browser audio/vibration limits:** Web Audio requires user interaction (e.g. clicking `Run Scenario`); `navigator.vibrate` only works on supported mobile browsers.
- **Heavy WebGL on low-end GPUs:** Headless/software WebGL can experience brief frame hiccups on rapid Day/Night switches (a `2D Track` fallback toggle is built in).
- **No real notification gateway:** SMS/Telegram/LoRa transmission is simulated locally in the outbox.
- **No physical build photos yet:** Bench demonstrator assembly is next on the roadmap; 3D visualisations represent the concept.
- **Playwright E2E tests** are planned in [`docs/validation-plan.md`](docs/validation-plan.md) rather than committed as CI specs yet.

---

## 7. Demo and Pitch Links
- **2-Minute Demo Video:** `[Add your YouTube / Google Drive link here]`
- **Pitch Deck (PPT / PDF):** `[Add your deck link here]`
- **Live Automated Walkthrough:** Run the app and click **`Start 2-Min Tutorial`** on `http://localhost:5173/#/`
- **ElevenLabs-Ready Voiceover Script:** [`docs/demo-script.md`](docs/demo-script.md)

---

## 8. Team — Robosapiens

| Member | Suggested Role Breakdown *(update as needed)* |
|---|---|
| **Antra Singh** | Product architecture, risk-scoring & alert state-machine design, documentation, demo pitch & presentation |
| **Nitesh Kumar Sahu** | Full-stack engineering (FastAPI + React + TypeScript), interactive 3D simulation & ESP32 bench firmware |

---

## Additional Documentation
- [`docs/architecture.md`](docs/architecture.md) · [`docs/risk-scoring-methodology.md`](docs/risk-scoring-methodology.md) · [`docs/hardware-design.md`](docs/hardware-design.md) · [`docs/demo-script.md`](docs/demo-script.md) · [`docs/validation-plan.md`](docs/validation-plan.md) · [`docs/privacy-and-safety.md`](docs/privacy-and-safety.md)

## License
MIT License — see [`LICENSE`](LICENSE).
