"""Unit tests for the deterministic Alert State Machine and Evidence Engine."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest

from app.services.alert_engine import AlertPolicy, evaluate_alert_state
from app.services.evidence_engine import pct_change, percentile_linear, summarize_samples


def _now() -> datetime:
    return datetime(2026, 12, 20, 14, 0, 0, tzinfo=timezone.utc)


def test_level_boundaries() -> None:
    now = _now()
    d0 = evaluate_alert_state(
        score=39.9, speed_kmh=40, speed_limit_kmh=40, response_check_speed_kmh=38,
        recent_l2_count_in_window=0, sensor_fault=False, event_time=now, last_buzzer_at=None,
    )
    assert d0.alert_level == 0 and not d0.level_2_active

    d1 = evaluate_alert_state(
        score=40.0, speed_kmh=45, speed_limit_kmh=40, response_check_speed_kmh=38,
        recent_l2_count_in_window=0, sensor_fault=False, event_time=now, last_buzzer_at=None,
    )
    assert d1.alert_level == 1 and d1.board_message == "THANK YOU"

    d2 = evaluate_alert_state(
        score=70.0, speed_kmh=55, speed_limit_kmh=40, response_check_speed_kmh=52,
        recent_l2_count_in_window=0, sensor_fault=False, event_time=now, last_buzzer_at=None,
    )
    assert d2.alert_level == 2 and d2.level_2_active and d2.strobe_active and d2.buzzer_active


def test_ignored_advisory_escalates_at_second_gate() -> None:
    d = evaluate_alert_state(
        score=52.0,
        speed_kmh=50.0,
        speed_limit_kmh=40.0,
        response_check_speed_kmh=48.0,  # > 40 km/h limit at 100-150 m check
        recent_l2_count_in_window=0,
        sensor_fault=False,
        event_time=_now(),
        last_buzzer_at=None,
    )
    assert d.ignored_warning is True
    assert d.level_2_active is True
    assert d.alert_level == 2
    assert "DANGER AHEAD" in d.board_message


def test_additive_level3_extreme_speed_preserves_level2() -> None:
    d = evaluate_alert_state(
        score=82.0,
        speed_kmh=78.0,
        speed_limit_kmh=40.0,  # 78/40 = 1.95 >= 1.5
        response_check_speed_kmh=68.0,
        recent_l2_count_in_window=0,
        sensor_fault=False,
        event_time=_now(),
        last_buzzer_at=None,
    )
    assert d.alert_level == 3
    assert d.level_2_active is True
    assert d.extreme_speed is True
    assert d.escalation_required is True
    assert d.strobe_active is True


def test_repeat_l2_events_escalate_to_level3() -> None:
    policy = AlertPolicy(repeat_l2_count=3, repeat_l2_window_min=10)
    d = evaluate_alert_state(
        score=72.0,
        speed_kmh=52.0,
        speed_limit_kmh=40.0,  # 1.3x < 1.5x (so NOT extreme speed)
        response_check_speed_kmh=50.0,
        recent_l2_count_in_window=2,  # + current = 3 -> triggers repeat escalation
        sensor_fault=False,
        event_time=_now(),
        last_buzzer_at=None,
        policy=policy,
    )
    assert d.extreme_speed is False
    assert d.repeat_escalation is True
    assert d.level_2_active is True
    assert d.alert_level == 3


def test_buzzer_cooldown_and_quiet_hours() -> None:
    now = _now()
    policy = AlertPolicy(buzzer_cooldown_sec=45, quiet_hours_enabled=True, quiet_hours_start=22, quiet_hours_end=6)

    # Cooldown hit (15s after last buzzer)
    d_cool = evaluate_alert_state(
        score=75.0, speed_kmh=55.0, speed_limit_kmh=40.0, response_check_speed_kmh=52.0,
        recent_l2_count_in_window=0, sensor_fault=False, event_time=now,
        last_buzzer_at=now - timedelta(seconds=15), policy=policy, local_hour_override=14,
    )
    assert d_cool.strobe_active is True
    assert d_cool.buzzer_active is False
    assert d_cool.buzzer_suppressed_reason is not None and "cooldown" in d_cool.buzzer_suppressed_reason.lower()

    # Quiet hours hit
    d_quiet = evaluate_alert_state(
        score=75.0, speed_kmh=55.0, speed_limit_kmh=40.0, response_check_speed_kmh=52.0,
        recent_l2_count_in_window=0, sensor_fault=False, event_time=now,
        last_buzzer_at=None, policy=policy, local_hour_override=23,
    )
    assert d_quiet.strobe_active is True
    assert d_quiet.buzzer_active is False
    assert d_quiet.buzzer_suppressed_reason is not None and "quiet-hours" in d_quiet.buzzer_suppressed_reason.lower()


def test_buzzer_cooldown_handles_naive_sqlite_timestamp() -> None:
    """Regression test: SQLite returns naive timestamps for last_buzzer_at."""
    now = _now()
    naive_last = (now - timedelta(seconds=10)).replace(tzinfo=None)
    d = evaluate_alert_state(
        score=78.0, speed_kmh=60.0, speed_limit_kmh=40.0, response_check_speed_kmh=55.0,
        recent_l2_count_in_window=0, sensor_fault=False, event_time=now,
        last_buzzer_at=naive_last, policy=AlertPolicy(buzzer_cooldown_sec=45),
    )
    assert d.strobe_active is True
    assert d.buzzer_active is False
    assert d.buzzer_suppressed_reason is not None and "cooldown" in d.buzzer_suppressed_reason.lower()


def test_sensor_fault_failsafe_caution() -> None:
    d = evaluate_alert_state(
        score=None, speed_kmh=None, speed_limit_kmh=40.0, response_check_speed_kmh=None,
        recent_l2_count_in_window=0, sensor_fault=True, event_time=_now(), last_buzzer_at=None,
    )
    assert d.sensor_fault is True
    assert d.board_message == "CAUTION — SENSOR CHECK"
    assert d.strobe_active is False
    assert d.buzzer_active is False
    assert d.escalation_required is False


def test_evidence_p85_and_pct_change() -> None:
    samples = [40, 42, 45, 50, 52, 55, 58, 60, 65, 70]
    summary = summarize_samples(samples)
    assert summary["sample_count"] == 10
    assert summary["mean_kmh"] == pytest.approx(53.7, abs=0.01)
    assert summary["median_kmh"] == pytest.approx(53.5, abs=0.01)
    assert percentile_linear(samples, 85.0) == pytest.approx(63.25, abs=0.01)
    assert pct_change(60.0, 45.0) == -25.0
    assert pct_change(0.0, 45.0) is None
