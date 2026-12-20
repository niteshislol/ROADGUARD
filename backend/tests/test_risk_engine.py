"""Unit tests for the deterministic Road Risk Score engine."""

from __future__ import annotations

import pytest

from app.services.risk_engine import (
    RiskInput,
    calculate_risk_score,
    classify_risk_label,
    compute_elapsed_ms_from_speed,
    compute_speed_from_gates,
)


def test_worked_example_village_crossing_82() -> None:
    """Reproduces the exact prompt worked example: 78 vs 40, vis=20%, ped, 2 near-misses => 82.0."""
    res = calculate_risk_score(
        RiskInput(
            speed_kmh=78.0,
            speed_limit_kmh=40.0,
            geometry_type="village_crossing",
            visibility_pct=20.0,
            pedestrian_present=True,
            animal_present=False,
            near_miss_count=2,
        )
    )
    assert res.components["speed"] == 100.0
    assert res.components["geometry"] == 60.0
    assert res.components["visibility"] == 80.0
    assert res.components["vru"] == 100.0
    assert res.components["history"] == pytest.approx(66.7, abs=0.1)
    assert res.weighted_contributions["speed"] == 30.0
    assert res.weighted_contributions["geometry"] == 15.0
    assert res.weighted_contributions["visibility"] == 12.0
    assert res.weighted_contributions["vru"] == 15.0
    assert res.weighted_contributions["history"] == 10.0
    assert res.score == 82.0
    assert res.label == "HIGH RISK"


def test_normal_highway_low_score() -> None:
    res = calculate_risk_score(
        RiskInput(
            speed_kmh=55.0,
            speed_limit_kmh=60.0,
            geometry_type="straight",
            visibility_pct=100.0,
            pedestrian_present=False,
            animal_present=False,
            near_miss_count=0,
        )
    )
    assert res.score == 0.0
    assert res.label == "NORMAL"


def test_speed_cap_at_1_5x_limit() -> None:
    at_cap = calculate_risk_score(
        RiskInput(speed_kmh=60.0, speed_limit_kmh=40.0, geometry_type="straight", visibility_pct=100.0)
    )
    above_cap = calculate_risk_score(
        RiskInput(speed_kmh=100.0, speed_limit_kmh=40.0, geometry_type="straight", visibility_pct=100.0)
    )
    assert at_cap.components["speed"] == 100.0
    assert above_cap.components["speed"] == 100.0
    assert at_cap.score == 30.0


def test_score_boundaries() -> None:
    assert classify_risk_label(39.9) == "NORMAL"
    assert classify_risk_label(40.0) == "MODERATE RISK"
    assert classify_risk_label(69.9) == "MODERATE RISK"
    assert classify_risk_label(70.0) == "HIGH RISK"


def test_history_and_vru_clamping() -> None:
    res = calculate_risk_score(
        RiskInput(
            speed_kmh=40.0,
            speed_limit_kmh=40.0,
            geometry_type="blind_curve",
            visibility_pct=0.0,
            animal_present=True,
            near_miss_count=9,  # > norm count 3, clamps to 100
        )
    )
    assert res.components["history"] == 100.0
    assert res.components["vru"] == 100.0
    assert res.score == 70.0  # 0 + 25 + 15 + 15 + 15
    assert res.label == "HIGH RISK"


def test_gate_a_b_speed_physics_roundtrip() -> None:
    elapsed_ms = compute_elapsed_ms_from_speed(10.0, 72.0)
    assert elapsed_ms == pytest.approx(500.0, abs=0.01)
    speed = compute_speed_from_gates(10.0, elapsed_ms / 1000.0)
    assert speed == pytest.approx(72.0, abs=0.01)


def test_invalid_inputs_raise() -> None:
    with pytest.raises(ValueError):
        calculate_risk_score(
            RiskInput(speed_kmh=50.0, speed_limit_kmh=0.0, geometry_type="straight", visibility_pct=50.0)
        )
    with pytest.raises(ValueError):
        calculate_risk_score(
            RiskInput(speed_kmh=50.0, speed_limit_kmh=40.0, geometry_type="straight", visibility_pct=120.0)
        )
