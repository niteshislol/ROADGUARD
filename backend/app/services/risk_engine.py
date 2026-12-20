"""Deterministic Road Risk Score engine (prototype formula — not crash probability).

R = wS*S + wG*G + wV*V + wP*P + wH*H
All sub-scores normalised to 0..100, final result clamped to 0..100 and rounded to 1 decimal.
Default weights are prototype assumptions and editable via Methodology & Settings:
  wS=0.30, wG=0.25, wV=0.15, wP=0.15, wH=0.15
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Mapping

DEFAULT_WEIGHTS: dict[str, float] = {
    "speed": 0.30,
    "geometry": 0.25,
    "visibility": 0.15,
    "vru": 0.15,
    "history": 0.15,
}

DEFAULT_GEOMETRY_RISK: dict[str, float] = {
    "straight": 0.0,
    "village_crossing": 60.0,
    "steep_descent": 70.0,
    "blind_curve": 100.0,
}

DEFAULT_THRESHOLDS: dict[str, float] = {
    "advisory_min": 40.0,
    "alarm_min": 70.0,
    "extreme_speed_ratio": 1.5,
}

DEFAULT_HISTORY_NORM_COUNT: int = 3
DEFAULT_HISTORY_WINDOW_DAYS: int = 7


def clamp(value: float, low: float = 0.0, high: float = 100.0) -> float:
    return max(low, min(high, value))


@dataclass(frozen=True)
class RiskInput:
    speed_kmh: float
    speed_limit_kmh: float
    geometry_type: str
    visibility_pct: float
    pedestrian_present: bool = False
    animal_present: bool = False
    near_miss_count: int = 0


@dataclass(frozen=True)
class RiskResult:
    score: float
    label: str
    components: dict[str, float]
    weighted_contributions: dict[str, float]
    weights_used: dict[str, float]
    geometry_risk_value: float
    history_norm_count: int
    speed_ratio: float
    disclaimer: str = field(
        default="Illustrative prototype score (0–100), not a scientifically validated crash probability."
    )


def compute_speed_from_gates(distance_m: float, elapsed_seconds: float) -> float:
    """Compute approach speed from close Gate A / Gate B pair."""
    if distance_m <= 0:
        raise ValueError("Gate distance must be positive.")
    if elapsed_seconds <= 0:
        raise ValueError("Elapsed time between gates must be positive.")
    return (distance_m / elapsed_seconds) * 3.6


def compute_elapsed_ms_from_speed(distance_m: float, speed_kmh: float) -> float:
    """Compute simulated Gate A -> Gate B elapsed time in milliseconds."""
    if distance_m <= 0:
        raise ValueError("Gate distance must be positive.")
    if speed_kmh <= 0:
        raise ValueError("Speed must be positive.")
    elapsed_sec = (distance_m * 3.6) / speed_kmh
    return elapsed_sec * 1000.0


def classify_risk_label(
    score: float,
    advisory_min: float = 40.0,
    alarm_min: float = 70.0,
) -> str:
    if score >= alarm_min:
        return "HIGH RISK"
    if score >= advisory_min:
        return "MODERATE RISK"
    return "NORMAL"


def calculate_risk_score(
    data: RiskInput,
    weights: Mapping[str, float] | None = None,
    geometry_lookup: Mapping[str, float] | None = None,
    history_norm_count: int = DEFAULT_HISTORY_NORM_COUNT,
    advisory_min: float = 40.0,
    alarm_min: float = 70.0,
) -> RiskResult:
    """Calculate the deterministic ROADGUARD prototype risk score."""
    if data.speed_limit_kmh <= 0:
        raise ValueError("speed_limit_kmh must be greater than zero.")
    if data.speed_kmh < 0:
        raise ValueError("speed_kmh cannot be negative.")
    if not (0.0 <= data.visibility_pct <= 100.0):
        raise ValueError("visibility_pct must be between 0 and 100.")
    if data.near_miss_count < 0:
        raise ValueError("near_miss_count cannot be negative.")
    if history_norm_count <= 0:
        raise ValueError("history_norm_count must be greater than zero.")

    w = {**DEFAULT_WEIGHTS, **(dict(weights) if weights else {})}
    g_map = {**DEFAULT_GEOMETRY_RISK, **(dict(geometry_lookup) if geometry_lookup else {})}

    speed_ratio = data.speed_kmh / data.speed_limit_kmh
    # S = clamp((((speed_kmh / speed_limit_kmh) - 1) / 0.5) * 100, 0, 100)
    s_comp = clamp((((speed_ratio) - 1.0) / 0.5) * 100.0, 0.0, 100.0)
    g_comp = clamp(float(g_map.get(data.geometry_type, 0.0)), 0.0, 100.0)
    v_comp = clamp(100.0 - data.visibility_pct, 0.0, 100.0)
    p_comp = 100.0 if (data.pedestrian_present or data.animal_present) else 0.0
    h_comp = clamp((data.near_miss_count / float(history_norm_count)) * 100.0, 0.0, 100.0)

    c_speed = round(w["speed"] * s_comp, 3)
    c_geom = round(w["geometry"] * g_comp, 3)
    c_vis = round(w["visibility"] * v_comp, 3)
    c_vru = round(w["vru"] * p_comp, 3)
    c_hist = round(w["history"] * h_comp, 3)

    raw_total = (
        w["speed"] * s_comp
        + w["geometry"] * g_comp
        + w["visibility"] * v_comp
        + w["vru"] * p_comp
        + w["history"] * h_comp
    )
    score = round(clamp(raw_total, 0.0, 100.0), 1)

    return RiskResult(
        score=score,
        label=classify_risk_label(score, advisory_min=advisory_min, alarm_min=alarm_min),
        components={
            "speed": round(s_comp, 1),
            "geometry": round(g_comp, 1),
            "visibility": round(v_comp, 1),
            "vru": round(p_comp, 1),
            "history": round(h_comp, 1),
        },
        weighted_contributions={
            "speed": round(c_speed, 2),
            "geometry": round(c_geom, 2),
            "visibility": round(c_vis, 2),
            "vru": round(c_vru, 2),
            "history": round(c_hist, 2),
        },
        weights_used=w,
        geometry_risk_value=round(g_comp, 1),
        history_norm_count=history_norm_count,
        speed_ratio=round(speed_ratio, 3),
    )
