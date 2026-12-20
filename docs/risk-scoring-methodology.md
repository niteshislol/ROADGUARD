# Risk Scoring Methodology (Prototype Assumptions)

> **Disclaimer:** Every coefficient, lookup value, threshold, cooldown, and rolling window listed here is an **editable prototype assumption**. None are scientifically validated crash-prediction coefficients, and the score is **not a probability of a crash**.

## Formula

```text
R = 0.30*S + 0.25*G + 0.15*V + 0.15*P + 0.15*H
```

Each sub-score is clamped to `[0, 100]`; final score `R` is clamped to `[0, 100]` and rounded to 1 decimal place.

| Factor | Formula | Default Assumption |
|---|---|---|
| **S** (Speed risk) | `clamp((((speed_kmh / speed_limit_kmh) - 1) / 0.5) * 100, 0, 100)` | Caps at `100` once speed reaches `1.5×` limit |
| **G** (Geometry) | Lookup map | `straight=0`, `village_crossing=60`, `steep_descent=70`, `blind_curve=100` |
| **V** (Visibility) | `100 - visibility_pct` | 0% = dense fog/pitch dark, 100% = clear daylight |
| **P** (Vulnerable user) | Binary conflict zone | `100` if pedestrian/animal present; else `0` |
| **H** (History) | `clamp((near_miss_count / 3) * 100, 0, 100)` | Configurable normalisation count (default `3`) |

## Worked Example (Reproduced in Simulator & Pytest)
- Segment: Village crossing (`G = 60`)
- Approach speed: `78 km/h` vs limit `40 km/h` (`S = 100`)
- Visibility: `20%` (`V = 80`)
- Pedestrian present (`P = 100`)
- Two near-misses in demo window (`H ≈ 66.7`)

```text
R = 0.30(100) + 0.25(60) + 0.15(80) + 0.15(100) + 0.15(66.7)
  = 30 + 15 + 12 + 15 + 10
  = 82.0  ("HIGH RISK" — illustrative prototype score)
```

## Alert State Machine (Additive Level 3)
- **Level 0 NORMAL**: `score < 40` (no warning).
- **Level 1 ADVISORY**: `40 ≤ score < 70` (shows speed, limit, `SLOW DOWN`). If downstream response-check (`100–150 m` past sign) detects `≤ limit`, displays `THANK YOU`.
- **Level 2 ALARM**: `score ≥ 70` OR Level 1 advisory ignored at downstream check (`> limit`). Displays `DANGER AHEAD`, activates strobe and rate-limited buzzer.
- **Level 3 ESCALATION (Additive)**: Extreme speed (`≥ 1.5×` limit) OR repeated Level 2 events (default `3` in `10` min). Keeps Level 2 roadside alarm active while adding simulated human escalation (queued in outbox if offline).
- **Sensor Fault Fail-Safe**: Never invents a speed reading; displays static `CAUTION — SENSOR CHECK` and logs the fault.
