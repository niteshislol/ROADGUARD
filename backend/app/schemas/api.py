"""Pydantic v2 request and response schemas."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator


class SimulationRunRequest(BaseModel):
    segment_id: str = Field(min_length=1, max_length=64)
    speed_kmh: float = Field(ge=0.0, le=220.0)
    speed_limit_kmh: float = Field(gt=0.0, le=140.0)
    geometry_type: Literal["straight", "village_crossing", "steep_descent", "blind_curve"]
    visibility_pct: float = Field(ge=0.0, le=100.0)
    pedestrian_present: bool = False
    animal_present: bool = False
    near_miss_count: int = Field(default=0, ge=0, le=50)
    driver_response: Literal["slows", "ignores"] = "slows"
    connectivity_state: Literal["online", "offline"] | None = None
    warning_mode: Literal["on", "baseline"] = "on"
    sensor_fault: bool = False
    gate_distance_m: float | None = Field(default=None, gt=0.5, le=50.0)
    response_check_distance_m: float | None = Field(default=None, ge=50.0, le=250.0)
    response_check_speed_override: float | None = Field(default=None, ge=0.0, le=220.0)
    scenario_name: str = Field(default="manual", max_length=80)
    local_hour_override: int | None = Field(default=None, ge=0, le=23)


class SegmentUpdateRequest(BaseModel):
    speed_limit_kmh: float | None = Field(default=None, gt=0.0, le=140.0)
    default_visibility_pct: float | None = Field(default=None, ge=0.0, le=100.0)
    near_miss_count: int | None = Field(default=None, ge=0, le=50)
    geometry_type: Literal["straight", "village_crossing", "steep_descent", "blind_curve"] | None = None
    enabled: bool | None = None
    notes: str | None = Field(default=None, max_length=500)


class WorkOrderCreateRequest(BaseModel):
    segment_id: str = Field(min_length=1, max_length=64)
    proposed_treatment: str | None = Field(default=None, max_length=160)
    review_notes: str | None = Field(default=None, max_length=600)


class WorkOrderUpdateRequest(BaseModel):
    status: Literal[
        "Draft",
        "Awaiting Authority Review",
        "Approved for Planning",
        "Completed",
        "Rejected",
    ] | None = None
    review_notes: str | None = Field(default=None, max_length=600)
    proposed_treatment: str | None = Field(default=None, max_length=160)


class SettingsUpdateRequest(BaseModel):
    weights: dict[str, float] | None = None
    geometry_risk: dict[str, float] | None = None
    thresholds: dict[str, float] | None = None
    history_norm_count: int | None = Field(default=None, ge=1, le=50)
    history_window_days: int | None = Field(default=None, ge=1, le=90)
    repeat_l2_count: int | None = Field(default=None, ge=1, le=20)
    repeat_l2_window_min: int | None = Field(default=None, ge=1, le=120)
    buzzer_cooldown_sec: int | None = Field(default=None, ge=0, le=600)
    quiet_hours: dict[str, Any] | None = None
    gate_distance_m: float | None = Field(default=None, gt=0.5, le=50.0)
    response_check_distance_m: float | None = Field(default=None, ge=100.0, le=150.0)

    @field_validator("weights")
    @classmethod
    def _validate_weights(cls, v: dict[str, float] | None) -> dict[str, float] | None:
        if v is None:
            return v
        for key in ("speed", "geometry", "visibility", "vru", "history"):
            if key in v and not (0.0 <= float(v[key]) <= 1.0):
                raise ValueError(f"Weight '{key}' must be between 0.0 and 1.0.")
        return v


class ConnectivityUpdateRequest(BaseModel):
    mode: Literal["online", "offline"]
    node_id: str | None = None


class NodeFaultToggleRequest(BaseModel):
    sensor_status: Literal["ok", "fault"]
