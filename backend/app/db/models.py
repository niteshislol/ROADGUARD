"""SQLAlchemy 2.0 ORM models for ROADGUARD AI (SQLite default, PostgreSQL-portable)."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


def utc_now() -> datetime:
    """Return timezone-aware UTC timestamp."""
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    """Base declarative class for all ORM entities."""


class Segment(Base):
    __tablename__ = "segments"

    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    corridor: Mapped[str] = mapped_column(String(120), nullable=False, default="Demo Rural Corridor")
    road_type: Mapped[str] = mapped_column(String(64), nullable=False)
    geometry_type: Mapped[str] = mapped_column(String(48), nullable=False, index=True)
    speed_limit_kmh: Mapped[float] = mapped_column(Float, nullable=False)
    default_visibility_pct: Mapped[float] = mapped_column(Float, nullable=False, default=80.0)
    near_miss_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    illustrative_lat: Mapped[float] = mapped_column(Float, nullable=False)
    illustrative_lng: Mapped[float] = mapped_column(Float, nullable=False)
    schematic_x: Mapped[float] = mapped_column(Float, nullable=False, default=50.0)
    schematic_y: Mapped[float] = mapped_column(Float, nullable=False, default=50.0)
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    synthetic: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="")

    nodes: Mapped[list[Node]] = relationship(back_populates="segment", cascade="all, delete-orphan")
    events: Mapped[list[VehicleEvent]] = relationship(back_populates="segment")
    work_orders: Mapped[list[WorkOrder]] = relationship(back_populates="segment")


class Node(Base):
    __tablename__ = "nodes"

    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    segment_id: Mapped[str] = mapped_column(ForeignKey("segments.id", ondelete="CASCADE"), nullable=False, index=True)
    node_code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    connectivity_state: Mapped[str] = mapped_column(String(24), nullable=False, default="online")
    battery_pct: Mapped[float] = mapped_column(Float, nullable=False, default=86.0)
    solar_charging: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    solar_watts: Mapped[float] = mapped_column(Float, nullable=False, default=14.5)
    sensor_status: Mapped[str] = mapped_column(String(24), nullable=False, default="ok")
    tamper_state: Mapped[str] = mapped_column(String(24), nullable=False, default="sealed")
    firmware_version: Mapped[str] = mapped_column(String(32), nullable=False, default="esp32-poc-0.4.2")
    heartbeat_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
    last_buzzer_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    board_message: Mapped[str] = mapped_column(String(120), nullable=False, default="SPEED OK")
    strobe_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    buzzer_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    synthetic: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    segment: Mapped[Segment] = relationship(back_populates="nodes")
    telemetry: Mapped[list[SensorTelemetry]] = relationship(back_populates="node", cascade="all, delete-orphan")


class SensorTelemetry(Base):
    __tablename__ = "sensor_telemetry"
    __table_args__ = (Index("ix_telemetry_node_ts", "node_id", "timestamp"),)

    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    node_id: Mapped[str] = mapped_column(ForeignKey("nodes.id", ondelete="CASCADE"), nullable=False)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
    speed_kmh: Mapped[float | None] = mapped_column(Float, nullable=True)
    visibility_pct: Mapped[float] = mapped_column(Float, nullable=False, default=80.0)
    pedestrian_present: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    animal_present: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    ldr_lux: Mapped[float] = mapped_column(Float, nullable=False, default=650.0)
    sensor_health: Mapped[str] = mapped_column(String(24), nullable=False, default="ok")
    battery_pct: Mapped[float] = mapped_column(Float, nullable=False, default=86.0)
    synthetic: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    node: Mapped[Node] = relationship(back_populates="telemetry")


class VehicleEvent(Base):
    __tablename__ = "vehicle_events"
    __table_args__ = (
        Index("ix_events_segment_time", "segment_id", "event_time"),
        Index("ix_events_level_time", "alert_level", "event_time"),
    )

    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    segment_id: Mapped[str] = mapped_column(ForeignKey("segments.id", ondelete="CASCADE"), nullable=False)
    node_id: Mapped[str] = mapped_column(ForeignKey("nodes.id", ondelete="CASCADE"), nullable=False)
    event_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
    anon_vehicle_id: Mapped[str] = mapped_column(String(32), nullable=False)
    scenario_name: Mapped[str] = mapped_column(String(80), nullable=False, default="manual")
    speed_kmh: Mapped[float | None] = mapped_column(Float, nullable=True)
    speed_limit_kmh: Mapped[float] = mapped_column(Float, nullable=False)
    gate_distance_m: Mapped[float] = mapped_column(Float, nullable=False, default=10.0)
    gate_a_ts: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    gate_b_ts: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    elapsed_ms: Mapped[float | None] = mapped_column(Float, nullable=True)
    response_check_distance_m: Mapped[float] = mapped_column(Float, nullable=False, default=120.0)
    response_check_speed_kmh: Mapped[float | None] = mapped_column(Float, nullable=True)
    driver_response: Mapped[str] = mapped_column(String(32), nullable=False, default="slows")
    warning_mode: Mapped[str] = mapped_column(String(24), nullable=False, default="on")
    risk_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    risk_label: Mapped[str] = mapped_column(String(32), nullable=False)
    factors_json: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    alert_level: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    level_2_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    ignored_warning: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    extreme_speed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    repeat_escalation: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    sensor_fault: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    board_message: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    strobe_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    buzzer_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    buzzer_suppressed_reason: Mapped[str | None] = mapped_column(String(240), nullable=True)
    connectivity_state: Mapped[str] = mapped_column(String(24), nullable=False, default="online")
    event_status: Mapped[str] = mapped_column(String(32), nullable=False, default="recorded")
    level_transitions_json: Mapped[list[dict[str, Any]]] = mapped_column(JSON, nullable=False, default=list)
    synthetic: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    segment: Mapped[Segment] = relationship(back_populates="events")
    alerts: Mapped[list[Alert]] = relationship(back_populates="event", cascade="all, delete-orphan")


class Alert(Base):
    __tablename__ = "alerts"
    __table_args__ = (Index("ix_alerts_state", "state", "queued_at"),)

    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    event_id: Mapped[str] = mapped_column(ForeignKey("vehicle_events.id", ondelete="CASCADE"), nullable=False, index=True)
    segment_id: Mapped[str] = mapped_column(ForeignKey("segments.id", ondelete="CASCADE"), nullable=False, index=True)
    level: Mapped[int] = mapped_column(Integer, nullable=False)
    destination_type: Mapped[str] = mapped_column(String(48), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    state: Mapped[str] = mapped_column(String(32), nullable=False, default="simulated_delivered")
    queued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
    delivered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    delivery_receipt: Mapped[str | None] = mapped_column(String(80), nullable=True)
    synthetic: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    event: Mapped[VehicleEvent] = relationship(back_populates="alerts")


class OutboxMessage(Base):
    __tablename__ = "outbox_messages"
    __table_args__ = (Index("ix_outbox_state", "state", "created_at"),)

    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    alert_id: Mapped[str | None] = mapped_column(ForeignKey("alerts.id", ondelete="SET NULL"), nullable=True)
    node_id: Mapped[str] = mapped_column(ForeignKey("nodes.id", ondelete="CASCADE"), nullable=False, index=True)
    message_type: Mapped[str] = mapped_column(String(64), nullable=False)
    payload_json: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    state: Mapped[str] = mapped_column(String(32), nullable=False, default="pending")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
    replayed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    receipt_code: Mapped[str | None] = mapped_column(String(64), nullable=True)
    synthetic: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)


class WorkOrder(Base):
    __tablename__ = "work_orders"
    __table_args__ = (Index("ix_work_orders_status", "status", "created_at"),)

    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    segment_id: Mapped[str] = mapped_column(ForeignKey("segments.id", ondelete="CASCADE"), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    trigger_evidence_json: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False, default=dict)
    violation_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    p85_speed_kmh: Mapped[float | None] = mapped_column(Float, nullable=True)
    peak_period: Mapped[str] = mapped_column(String(64), nullable=False, default="Evening / low visibility")
    proposed_treatment: Mapped[str] = mapped_column(String(120), nullable=False)
    rationale: Mapped[str] = mapped_column(Text, nullable=False)
    review_notes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    status: Mapped[str] = mapped_column(String(48), nullable=False, default="Draft")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
    synthetic: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    segment: Mapped[Segment] = relationship(back_populates="work_orders")


class EvidenceRun(Base):
    __tablename__ = "evidence_runs"
    __table_args__ = (Index("ix_evidence_segment_cohort", "segment_id", "cohort"),)

    id: Mapped[str] = mapped_column(String(48), primary_key=True)
    segment_id: Mapped[str] = mapped_column(ForeignKey("segments.id", ondelete="CASCADE"), nullable=False)
    cohort: Mapped[str] = mapped_column(String(32), nullable=False)  # "baseline" or "intervention"
    label: Mapped[str] = mapped_column(String(120), nullable=False)
    speed_samples_json: Mapped[list[float]] = mapped_column(JSON, nullable=False, default=list)
    sample_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    mean_kmh: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    median_kmh: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    p85_kmh: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
    synthetic: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)


class AppSetting(Base):
    __tablename__ = "app_settings"

    key: Mapped[str] = mapped_column(String(80), primary_key=True)
    value_json: Mapped[Any] = mapped_column(JSON, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utc_now)
