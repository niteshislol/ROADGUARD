# Validation Plan & Test Matrix

## Automated Tests Included
1. **Backend (`backend/.venv/bin/pytest -v`)** — 19 deterministic unit + API integration tests:
   - Worked example (`78 vs 40`, village crossing, vis `20%`, pedestrian, `2` near-misses → `82.0 HIGH RISK`)
   - Score thresholds (`39.9`, `40.0`, `69.9`, `70.0`), speed cap at `1.5×`, clamping, invalid inputs
   - Gate A/B timing physics round-trip
   - Ignored-warning downstream check escalation & `THANK YOU` slowdown
   - Additive Level 3 (extreme speed & repeat L2 window) preserving `level_2_active=True`
   - Buzzer cooldown & quiet-hours suppression
   - Sensor fault fail-safe (`CAUTION`, `speed_kmh=None`)
   - Offline outbox queue + replay receipt
   - Evidence Mode mean, median, linear P85, percentage change
   - API validation (`422`), unknown segment (`404`), CSV exports, work order create/update, demo reset
2. **Frontend (`cd frontend && npm run typecheck && npm run test && npm run build`)**:
   - Strict TypeScript compilation (`tsc --noEmit`)
   - Vitest unit tests (`format.test.ts`) + React Testing Library shell disclosure test (`AppShell.test.tsx`)
   - Vite production bundle (`vite build`) with code-split chunks (`charts`, `map`, `three`)

## Manual QA Checklist
- [ ] Offline SVG schematic fallback works in **Road Network Map** with zero external tile dependency.
- [ ] Reduced-motion toggle pauses strobe animation and vehicle motion.
- [ ] **Hardware Lab (3D)** renders gracefully and falls back to schematic SVG if WebGL is disabled.
- [ ] All CSV exports contain `# SYNTHETIC DEMO DATA` headers and no personal data.
