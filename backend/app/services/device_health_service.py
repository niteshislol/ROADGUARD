"""Device health evaluation helpers (heartbeat age, battery, sensor fault fail-safe)."""

from __future__ import annotations

from datetime import datetime, timezone

from app.db.models import Node


def compute_node_health_summary(node: Node, queued_count: int, now: datetime | None = None) -> dict[str, object]:
    """Derive human-readable health status for a demo roadside node."""
    ref = now or datetime.now(timezone.utc)
    hb = node.heartbeat_at
    if hb.tzinfo is None:
        hb = hb.replace(tzinfo=timezone.utc)
    heartbeat_age_sec = max(0, round((ref - hb).total_seconds()))

    if node.sensor_status != "ok":
        overall_status = "fault"
    elif node.tamper_state != "sealed":
        overall_status = "tamper"
    elif node.connectivity_state != "online":
        overall_status = "offline"
    elif node.battery_pct < 25:
        overall_status = "low_battery"
    elif heartbeat_age_sec > 300:
        overall_status = "stale"
    else:
        overall_status = "healthy"

    return {
        "node_id": node.id,
        "node_code": node.node_code,
        "segment_id": node.segment_id,
        "overall_status": overall_status,
        "connectivity_state": node.connectivity_state,
        "heartbeat_at": hb.isoformat(),
        "heartbeat_age_sec": heartbeat_age_sec,
        "battery_pct": round(node.battery_pct, 1),
        "solar_charging": node.solar_charging,
        "solar_watts": round(node.solar_watts, 1),
        "sensor_status": node.sensor_status,
        "tamper_state": node.tamper_state,
        "firmware_version": node.firmware_version,
        "board_message": node.board_message,
        "strobe_active": node.strobe_active,
        "buzzer_active": node.buzzer_active,
        "queued_events": queued_count,
        "failsafe_active": node.sensor_status != "ok",
        "synthetic": True,
    }
