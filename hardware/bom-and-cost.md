# Indicative Bench Demonstrator Bill of Materials (BOM)

> **Disclaimer:** Prices below are **indicative retail estimates (INR / USD)** for planning a safe tabletop/bench proof of concept. Actual field-grade, IP66-certified roadside hardware costs differ significantly and require formal engineering procurement.

| # | Component | Spec / Role | Qty | Est. Cost (INR) | Est. Cost (USD) |
|---|---|---|---:|---:|---:|
| 1 | ESP32 DevKit v1 | Edge controller (Wi-Fi/BLE, local L0–L2 logic) | 1 | ₹450 | $5.40 |
| 2 | IR Break-Beam Sensor Pair | Close Gate A & Gate B speed-timing pair | 2 | ₹500 | $6.00 |
| 3 | PIR Motion Sensor (HC-SR501) | Vulnerable road user proxy (no camera/ANPR) | 1 | ₹120 | $1.45 |
| 4 | LDR + 10 kΩ Resistor | Ambient visibility / dusk detection | 1 | ₹30 | $0.35 |
| 5 | P10 LED Matrix Panel (Single-Colour) | Dynamic speed / warning message board | 1 | ₹750 | $9.00 |
| 6 | Low-Voltage Amber Strobe LED | Level 2 high-conspicuity beacon | 1 | ₹280 | $3.35 |
| 7 | Piezo Buzzer + MOSFET Driver | Rate-limited Level 2 audio alert | 1 | ₹140 | $1.70 |
| 8 | Solar Panel (20W, 12V) + Bracket | Off-grid charging demonstrator | 1 | ₹1,150 | $13.80 |
| 9 | Charge Controller + LiFePO4 12.8V 6Ah | Regulated battery storage | 1 | ₹1,650 | $19.80 |
| 10 | Buck Converter (12V → 5V 5A) | Clean power rail for LED board & ESP32 | 1 | ₹180 | $2.15 |
| 11 | Weatherproof Project Box (IP65) | Demo enclosure & cable glands | 1 | ₹450 | $5.40 |
| 12 | Mounting Frame, Fasteners & Jumpers | Tabletop track & wiring harness | 1 | ₹400 | $4.80 |
| | **Estimated Bench PoC Total** | *Excluding optional LoRa / radar upgrade* | | **₹6,100** | **~$73.20** |

*Optional field-pilot upgrades (not included in software PoC): validated Doppler radar for downstream `100–150 m` response check, LoRa SX1278 / ESP-NOW second node, surge protection, structural wind-load certified pole.*
