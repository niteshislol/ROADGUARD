# Hardware Design Concept & Bench Demonstrator

> **Important:** The 3D model in Hardware Lab is a conceptual design visualisation, **not** certified engineering CAD. Any real roadside installation is outside this hackathon PoC and requires structural, electrical, weatherproofing, and road-authority statutory approvals.

## Recommended Safe Bench Demonstrator BOM
- **Controller:** ESP32 dev board (runs local Level 0–2 logic & simulated outbox queue)
- **Close Speed Pair (Gate A & B):** Two calibrated IR break-beam sensors mounted a known short distance apart on a tabletop track (`speed_kmh = distance_m / elapsed_s * 3.6`)
- **Downstream Response-Check:** Separate conceptual zone `100–150 m` past the warning sign (software-simulated in PoC; physical field build would require a separate calibrated speed pair or validated radar)
- **Context Sensors:** LDR ambient light sensor + PIR/thermal motion housing (no camera, no ANPR)
- **Display & Actuators:** P10/LED matrix strip, low-voltage amber strobe beacon, piezo buzzer (rate-limited with cooldown & quiet hours)
- **Power Concept:** Solar panel + adjustable bracket + MPPT/charge controller + battery bank (tabletop PoC uses safe low-voltage USB/battery supply)
- **Optional Link:** ESP-NOW / LoRa second bench node demonstration

## Non-Goals & Approvals
- No public-road installation instructions are provided.
- Wind load, foundation sizing, IP65/IP66 enclosure certification, surge protection, glare compliance, and PWD/panchayat permissions are mandatory before field pilots.
