# ROADGUARD AI — System Architecture

> **Notice:** ROADGUARD AI is a synthetic software proof of concept (PoC). No real roadside sensor, GSM/LoRa modem, SMS/Telegram gateway, or public-road deployment exists.

```mermaid
flowchart LR
  subgraph EdgeConcept["Simulated Roadside Edge Unit (ESP32 Concept)"]
    V["Approaching Vehicle"] --> GA["Gate A (IR / Optical)"]
    GA --> GB["Gate B (Close Speed Pair)"]
    GB --> ENG["Edge Risk & Alert Engine"]
    LDR["LDR + PIR/Thermal Concept"] --> ENG
    ENG --> LED["P10 LED Board / Strobe / Buzzer"]
    LED --> RC["Downstream Response-Check (+100-150 m)"]
    RC --> ENG
  end

  subgraph Backend["FastAPI + SQLite (Local PoC Server)"]
    SIM["simulation_service"]
    RISK["risk_engine"]
    ALERT["alert_engine"]
    OBX["outbox_service"]
    WO["work_order_engine"]
    EVD["evidence_engine"]
    DB[("SQLite (PostgreSQL-portable SQLAlchemy)")]
    SIM --> RISK --> ALERT --> OBX --> DB
    DB --> WO
    DB --> EVD
  end

  subgraph Frontend["React + TypeScript + Vite Command Centre"]
    UI["10 Views: Overview, Simulator, Map, Segments, Events, Work Orders, Evidence, 3D Lab, Health, Settings"]
  end

  ENG -. "Simulated HTTP / Offline Outbox" .-> SIM
  UI <--> Backend
```

## Service Boundaries
- **`risk_engine.py`**: Deterministic factor normalisation (`S`, `G`, `V`, `P`, `H`) and weighted sum (`0..100`, 1 decimal).
- **`alert_engine.py`**: Level 0–3 state machine, ignored-warning downstream check, additive Level 3 escalation, buzzer cooldown, quiet hours, and sensor-fault fail-safe `CAUTION`.
- **`simulator.py`**: 6 preset scenarios plus manual runs, Gate A/B timing round-trip, event persistence, node state update, and simulated alert/outbox creation.
- **`outbox_service.py`**: Store-and-forward queue while simulated node connectivity is offline; replay creates synthetic receipts when reconnected.
- **`work_order_engine.py`**: Rule-based planning recommendations from synthetic alert evidence. Never authorises construction.
- **`evidence_engine.py`**: Synthetic cohort statistics (count, mean, median, linear P85, percentage change).
- **`device_health_service.py`**: Heartbeat age, solar/battery status, tamper flag, and fail-safe diagnostics.
