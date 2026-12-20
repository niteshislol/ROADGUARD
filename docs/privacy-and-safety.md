# Privacy, Safety & Honesty Disclosures

## Privacy by Design
- **No ANPR / No Cameras:** ROADGUARD AI does not perform number-plate recognition, face recognition, or video recording in the MVP.
- **Anonymous Event IDs:** Vehicle passes are tagged with random synthetic identifiers (`ANON-XXXX`) only.
- **PII-Free Structured Logs:** Backend logs omit personal identifiers, phone numbers, and raw client secrets.

## Safety & Statutory Scope
- **Software Simulation Only:** All sensor readings, alerts, outbox receipts, map coordinates, and before/after cohorts are explicitly synthetic.
- **No Construction Authority:** Work Orders remain strictly in a planning/review workflow (`Draft` → `Awaiting Authority Review` → `Approved for Planning` → `Completed` / `Rejected`).
- **Fail-Safe Defaults:** When a speed sensor is marked faulty, the node refuses to invent a speed value and shows static `CAUTION — SENSOR CHECK`.
- **Accessibility:** Reduced-motion mode suppresses flashing strobe effects and animation; all status indicators include text equivalents.
