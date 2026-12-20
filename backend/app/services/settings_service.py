"""Typed settings loader/updater backed by AppSetting rows."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy.orm import Session

from app.core.config import settings as env_settings
from app.db.models import AppSetting
from app.services.alert_engine import AlertPolicy
from app.services.risk_engine import (
    DEFAULT_GEOMETRY_RISK,
    DEFAULT_HISTORY_NORM_COUNT,
    DEFAULT_HISTORY_WINDOW_DAYS,
    DEFAULT_THRESHOLDS,
    DEFAULT_WEIGHTS,
)

DEFAULT_SETTINGS_MAP: dict[str, tuple[Any, str]] = {
    "weights": (
        dict(DEFAULT_WEIGHTS),
        "Prototype risk factor weights (sum ideally 1.0). Not scientifically validated coefficients.",
    ),
    "geometry_risk": (
        dict(DEFAULT_GEOMETRY_RISK),
        "Prototype geometry lookup values (0–100 scale).",
    ),
    "thresholds": (
        dict(DEFAULT_THRESHOLDS),
        "Prototype score thresholds for advisory/alarm and extreme speed multiplier.",
    ),
    "history_norm_count": (
        DEFAULT_HISTORY_NORM_COUNT,
        "Number of recent near-misses that maps H component to 100.",
    ),
    "history_window_days": (
        DEFAULT_HISTORY_WINDOW_DAYS,
        "Rolling day window used for displaying near-miss history.",
    ),
    "repeat_l2_count": (
        env_settings.default_repeat_l2_count,
        "Repeated Level 2 count threshold in rolling window to trigger Level 3 escalation.",
    ),
    "repeat_l2_window_min": (
        env_settings.default_repeat_l2_window_min,
        "Rolling minute window for repeated Level 2 escalation check.",
    ),
    "buzzer_cooldown_sec": (
        env_settings.default_buzzer_cooldown_sec,
        "Minimum cooldown between audible buzzer activations on a node.",
    ),
    "quiet_hours": (
        {"enabled": False, "start_hour": 22, "end_hour": 6},
        "Optional night-time audio buzzer suppression policy (visual strobe stays active).",
    ),
    "gate_distance_m": (
        env_settings.default_gate_distance_m,
        "Close Gate A to Gate B approach-speed measurement separation (metres).",
    ),
    "response_check_distance_m": (
        env_settings.default_response_check_distance_m,
        "Downstream response-check sensor distance beyond warning sign (100–150 m).",
    ),
    "connectivity_global": (
        {"mode": "online"},
        "Simulated node-to-cloud connectivity state (independent of local web server).",
    ),
}


def ensure_default_settings(db: Session) -> None:
    now = datetime.now(timezone.utc)
    for key, (val, desc) in DEFAULT_SETTINGS_MAP.items():
        if db.get(AppSetting, key) is None:
            db.add(AppSetting(key=key, value_json=val, description=desc, updated_at=now))
    db.flush()


def get_all_settings(db: Session) -> dict[str, Any]:
    ensure_default_settings(db)
    rows = db.query(AppSetting).all()
    return {row.key: row.value_json for row in rows}


def get_setting(db: Session, key: str) -> Any:
    ensure_default_settings(db)
    row = db.get(AppSetting, key)
    if row is None:
        return DEFAULT_SETTINGS_MAP[key][0]
    return row.value_json


def update_settings(db: Session, updates: dict[str, Any]) -> dict[str, Any]:
    ensure_default_settings(db)
    now = datetime.now(timezone.utc)
    for key, value in updates.items():
        if key not in DEFAULT_SETTINGS_MAP:
            continue
        row = db.get(AppSetting, key)
        if row is not None:
            row.value_json = value
            row.updated_at = now
        else:
            db.add(
                AppSetting(
                    key=key,
                    value_json=value,
                    description=DEFAULT_SETTINGS_MAP[key][1],
                    updated_at=now,
                )
            )
    db.commit()
    return get_all_settings(db)


def build_alert_policy(db: Session) -> AlertPolicy:
    cfg = get_all_settings(db)
    thresholds = cfg.get("thresholds", DEFAULT_THRESHOLDS)
    quiet = cfg.get("quiet_hours", {"enabled": False, "start_hour": 22, "end_hour": 6})
    return AlertPolicy(
        advisory_min=float(thresholds.get("advisory_min", 40.0)),
        alarm_min=float(thresholds.get("alarm_min", 70.0)),
        extreme_speed_ratio=float(thresholds.get("extreme_speed_ratio", 1.5)),
        repeat_l2_count=int(cfg.get("repeat_l2_count", 3)),
        repeat_l2_window_min=int(cfg.get("repeat_l2_window_min", 10)),
        buzzer_cooldown_sec=int(cfg.get("buzzer_cooldown_sec", 45)),
        quiet_hours_enabled=bool(quiet.get("enabled", False)),
        quiet_hours_start=int(quiet.get("start_hour", 22)),
        quiet_hours_end=int(quiet.get("end_hour", 6)),
    )
