"""Deterministic Alert State Machine (Levels 0–3, additive L3, response-check, cooldown, fail-safe)."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone


@dataclass(frozen=True)
class AlertPolicy:
    advisory_min: float = 40.0
    alarm_min: float = 70.0
    extreme_speed_ratio: float = 1.5
    repeat_l2_count: int = 3
    repeat_l2_window_min: int = 10
    buzzer_cooldown_sec: int = 45
    quiet_hours_enabled: bool = False
    quiet_hours_start: int = 22  # 22:00 local demo time
    quiet_hours_end: int = 6     # 06:00 local demo time


@dataclass(frozen=True)
class AlertDecision:
    alert_level: int  # 0, 1, 2, 3
    level_2_active: bool
    ignored_warning: bool
    extreme_speed: bool
    repeat_escalation: bool
    sensor_fault: bool
    board_message: str
    strobe_active: bool
    buzzer_active: bool
    buzzer_suppressed_reason: str | None
    escalation_required: bool
    escalation_reasons: list[str] = field(default_factory=list)
    transitions: list[dict[str, str | int]] = field(default_factory=list)


def is_in_quiet_hours(hour: int, start_hour: int, end_hour: int) -> bool:
    if start_hour == end_hour:
        return False
    if start_hour < end_hour:
        return start_hour <= hour < end_hour
    # Overnight window (e.g. 22 -> 6)
    return hour >= start_hour or hour < end_hour


def evaluate_alert_state(
    *,
    score: float | None,
    speed_kmh: float | None,
    speed_limit_kmh: float,
    response_check_speed_kmh: float | None,
    recent_l2_count_in_window: int,
    sensor_fault: bool,
    event_time: datetime,
    last_buzzer_at: datetime | None,
    warning_mode: str = "on",
    policy: AlertPolicy | None = None,
    local_hour_override: int | None = None,
) -> AlertDecision:
    """Evaluate roadside warning outputs and human escalation state."""
    pol = policy or AlertPolicy()
    transitions: list[dict[str, str | int]] = []

    # Fail-safe: faulty sensor NEVER invents a speed reading -> static CAUTION state
    if sensor_fault or speed_kmh is None or score is None:
        transitions.append({
            "stage": "sensor_check",
            "level": 0,
            "reason": "Sensor fault detected — fail-safe static CAUTION mode active; no speed fabricated.",
        })
        return AlertDecision(
            alert_level=0,
            level_2_active=False,
            ignored_warning=False,
            extreme_speed=False,
            repeat_escalation=False,
            sensor_fault=True,
            board_message="CAUTION — SENSOR CHECK",
            strobe_active=False,
            buzzer_active=False,
            buzzer_suppressed_reason="Fail-safe sensor fault mode suppresses audio alarm.",
            escalation_required=False,
            escalation_reasons=[],
            transitions=transitions,
        )

    # Baseline mode: record telemetry/risk without activating roadside warning hardware
    if warning_mode == "baseline":
        transitions.append({
            "stage": "baseline_mode",
            "level": 0,
            "reason": "Warnings OFF (baseline cohort) — event recorded for comparison without roadside display.",
        })
        return AlertDecision(
            alert_level=0,
            level_2_active=False,
            ignored_warning=False,
            extreme_speed=(speed_kmh / speed_limit_kmh) >= pol.extreme_speed_ratio,
            repeat_escalation=False,
            sensor_fault=False,
            board_message="DISPLAY OFF (BASELINE)",
            strobe_active=False,
            buzzer_active=False,
            buzzer_suppressed_reason="Baseline cohort — warning outputs disabled.",
            escalation_required=False,
            escalation_reasons=[],
            transitions=transitions,
        )

    # Initial decision from close Gate A/B speed & risk score
    base_level = 0
    if score >= pol.alarm_min:
        base_level = 2
        transitions.append({
            "stage": "approach_gates",
            "level": 2,
            "reason": f"Score {score:.1f} >= {pol.alarm_min:.0f} alarm threshold.",
        })
    elif score >= pol.advisory_min:
        base_level = 1
        transitions.append({
            "stage": "approach_gates",
            "level": 1,
            "reason": f"Score {score:.1f} in advisory range ({pol.advisory_min:.0f}–{pol.alarm_min - 0.1:.1f}).",
        })
    else:
        transitions.append({
            "stage": "approach_gates",
            "level": 0,
            "reason": f"Score {score:.1f} < {pol.advisory_min:.0f} normal threshold.",
        })

    # Separate downstream response-check sensor (100–150 m past the warning sign)
    ignored_warning = False
    thank_you = False
    if base_level == 1 and response_check_speed_kmh is not None:
        if response_check_speed_kmh > speed_limit_kmh:
            ignored_warning = True
            base_level = 2
            transitions.append({
                "stage": "response_check",
                "level": 2,
                "reason": (
                    f"Advisory ignored at downstream check ({response_check_speed_kmh:.0f} > "
                    f"{speed_limit_kmh:.0f} km/h limit); escalated to Level 2 ALARM."
                ),
            })
        else:
            thank_you = True
            transitions.append({
                "stage": "response_check",
                "level": 1,
                "reason": (
                    f"Driver slowed to {response_check_speed_kmh:.0f} km/h "
                    f"(<= {speed_limit_kmh:.0f} km/h limit); board displays THANK YOU."
                ),
            })
    elif base_level >= 2 and response_check_speed_kmh is not None and response_check_speed_kmh > speed_limit_kmh:
        ignored_warning = True
        transitions.append({
            "stage": "response_check",
            "level": 2,
            "reason": (
                f"Vehicle remained above limit ({response_check_speed_kmh:.0f} > "
                f"{speed_limit_kmh:.0f} km/h) at downstream response-check point."
            ),
        })

    level_2_active = base_level >= 2
    extreme_speed = (speed_kmh / speed_limit_kmh) >= pol.extreme_speed_ratio
    # Include the current event in the rolling count if Level 2 is active
    effective_l2_count = recent_l2_count_in_window + (1 if level_2_active else 0)
    repeat_escalation = level_2_active and (effective_l2_count >= pol.repeat_l2_count)

    escalation_reasons: list[str] = []
    if extreme_speed:
        escalation_reasons.append(
            f"Extreme speed {speed_kmh:.0f} km/h >= {pol.extreme_speed_ratio:.1f}x "
            f"segment limit ({speed_limit_kmh:.0f} km/h)."
        )
    if repeat_escalation:
        escalation_reasons.append(
            f"{effective_l2_count} Level 2 events within rolling {pol.repeat_l2_window_min}-minute window "
            f"(threshold: {pol.repeat_l2_count})."
        )

    escalation_required = bool(escalation_reasons)
    overall_level = 3 if escalation_required else base_level

    if escalation_required:
        transitions.append({
            "stage": "escalation",
            "level": 3,
            "reason": "Additive Level 3 escalation triggered: " + " ".join(escalation_reasons),
        })

    # LED board message
    speed_int = round(speed_kmh)
    limit_int = round(speed_limit_kmh)
    if thank_you and not level_2_active and not escalation_required:
        board_message = "THANK YOU"
    elif level_2_active or (overall_level == 3 and score >= pol.alarm_min):
        board_message = f"{speed_int} KM/H | LIMIT {limit_int} | DANGER AHEAD"
    elif overall_level == 1 or (overall_level == 3 and base_level == 1):
        board_message = f"{speed_int} KM/H | LIMIT {limit_int} | SLOW DOWN"
    elif overall_level == 3:
        board_message = f"{speed_int} KM/H | LIMIT {limit_int} | DANGER AHEAD"
    else:
        board_message = f"{speed_int} KM/H | LIMIT {limit_int} | SAFE"

    # Strobe and rate-limited buzzer (active only when Level 2 roadside alarm is active)
    strobe_active = level_2_active
    buzzer_active = False
    buzzer_suppressed_reason: str | None = None

    if level_2_active:
        check_hour = local_hour_override if local_hour_override is not None else event_time.hour
        in_cooldown = False
        elapsed_sec = 0.0
        if last_buzzer_at is not None:
            evt_utc = event_time if event_time.tzinfo is not None else event_time.replace(tzinfo=timezone.utc)
            last_utc = last_buzzer_at if last_buzzer_at.tzinfo is not None else last_buzzer_at.replace(tzinfo=timezone.utc)
            elapsed_sec = (evt_utc - last_utc).total_seconds()
            if 0 <= elapsed_sec < pol.buzzer_cooldown_sec:
                in_cooldown = True

        if pol.quiet_hours_enabled and is_in_quiet_hours(check_hour, pol.quiet_hours_start, pol.quiet_hours_end):
            buzzer_suppressed_reason = (
                f"Quiet-hours policy active ({pol.quiet_hours_start:02d}:00–{pol.quiet_hours_end:02d}:00); "
                "visual strobe kept active, audio buzzer suppressed."
            )
        elif in_cooldown:
            remaining = max(1, round(pol.buzzer_cooldown_sec - elapsed_sec))
            buzzer_suppressed_reason = (
                f"Buzzer cooldown active ({remaining}s remaining of {pol.buzzer_cooldown_sec}s window) "
                "to prevent noise fatigue."
            )
        else:
            buzzer_active = True

    return AlertDecision(
        alert_level=overall_level,
        level_2_active=level_2_active,
        ignored_warning=ignored_warning,
        extreme_speed=extreme_speed,
        repeat_escalation=repeat_escalation,
        sensor_fault=False,
        board_message=board_message,
        strobe_active=strobe_active,
        buzzer_active=buzzer_active,
        buzzer_suppressed_reason=buzzer_suppressed_reason,
        escalation_required=escalation_required,
        escalation_reasons=escalation_reasons,
        transitions=transitions,
    )
