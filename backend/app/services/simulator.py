"""Simulation service orchestrating presets, Gate A/B speed physics, risk scoring, alert state, and offline outbox."""

from __future__ import annotations

import logging
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.logging import log_event
from app.db.models import Alert, Node, Segment, SensorTelemetry, VehicleEvent
from app.services.alert_engine import evaluate_alert_state
from app.services.outbox_service import enqueue_level3_message
from app.services.risk_engine import (
    RiskInput,
    calculate_risk_score,
    compute_elapsed_ms_from_speed,
    compute_speed_from_gates,
)
from app.services.settings_service import build_alert_policy, get_all_settings

logger = logging.getLogger("roadguard.simulator")

SCENARIO_PRESETS: list[dict[str, Any]] = [
    {
        "id": "normal_highway",
        "name": "Normal Highway",
        "description": "Free-flowing daytime traffic below the limit on a straight rural highway.",
        "segment_id": "seg-highway-straight",
        "speed_kmh": 54.0,
        "speed_limit_kmh": 60.0,
        "geometry_type": "straight",
        "visibility_pct": 92.0,
        "pedestrian_present": False,
        "animal_present": False,
        "near_miss_count": 0,
        "driver_response": "slows",
        "connectivity_state": "online",
        "warning_mode": "on",
        "sensor_fault": False,
    },
    {
        "id": "village_overspeed",
        "name": "Overspeeding at Village Crossing",
        "description": "Worked example: 78 vs 40 km/h, visibility 20%, pedestrian present, 2 near-misses -> score 82.0 HIGH RISK.",
        "segment_id": "seg-village-xing",
        "speed_kmh": 78.0,
        "speed_limit_kmh": 40.0,
        "geometry_type": "village_crossing",
        "visibility_pct": 20.0,
        "pedestrian_present": True,
        "animal_present": False,
        "near_miss_count": 2,
        "driver_response": "ignores",
        "connectivity_state": "online",
        "warning_mode": "on",
        "sensor_fault": False,
    },
    {
        "id": "night_blind_curve",
        "name": "Night Blind Curve",
        "description": "Approaching a blind curve at night with fog (15% visibility) and high near-miss history.",
        "segment_id": "seg-blind-curve",
        "speed_kmh": 52.0,
        "speed_limit_kmh": 35.0,
        "geometry_type": "blind_curve",
        "visibility_pct": 15.0,
        "pedestrian_present": False,
        "animal_present": False,
        "near_miss_count": 3,
        "driver_response": "ignores",
        "connectivity_state": "online",
        "warning_mode": "on",
        "sensor_fault": False,
    },
    {
        "id": "vulnerable_crossing",
        "name": "Pedestrian/Cattle Crossing",
        "description": "Moderate approach speed with livestock entering the conflict zone at dusk.",
        "segment_id": "seg-canal-crossing",
        "speed_kmh": 48.0,
        "speed_limit_kmh": 40.0,
        "geometry_type": "village_crossing",
        "visibility_pct": 45.0,
        "pedestrian_present": False,
        "animal_present": True,
        "near_miss_count": 1,
        "driver_response": "slows",
        "connectivity_state": "online",
        "warning_mode": "on",
        "sensor_fault": False,
    },
    {
        "id": "driver_ignores_warning",
        "name": "Driver Ignores Warning",
        "description": "Initial score triggers Level 1 ADVISORY; downstream check (120 m) sees no slowing -> escalates to Level 2 ALARM.",
        "segment_id": "seg-steep-descent",
        "speed_kmh": 52.0,
        "speed_limit_kmh": 40.0,
        "geometry_type": "steep_descent",
        "visibility_pct": 70.0,
        "pedestrian_present": False,
        "animal_present": False,
        "near_miss_count": 1,
        "driver_response": "ignores",
        "connectivity_state": "online",
        "warning_mode": "on",
        "sensor_fault": False,
    },
    {
        "id": "node_offline",
        "name": "Node Offline",
        "description": "Local Level 0–2 alarm runs immediately while Level 3 escalation is queued in the offline store-and-forward outbox.",
        "segment_id": "seg-canal-crossing",
        "speed_kmh": 68.0,
        "speed_limit_kmh": 40.0,
        "geometry_type": "village_crossing",
        "visibility_pct": 30.0,
        "pedestrian_present": True,
        "animal_present": False,
        "near_miss_count": 2,
        "driver_response": "ignores",
        "connectivity_state": "offline",
        "warning_mode": "on",
        "sensor_fault": False,
    },
]


def _new_id(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:8].upper()}"


def run_simulation(
    db: Session,
    *,
    segment_id: str,
    speed_kmh: float,
    speed_limit_kmh: float,
    geometry_type: str,
    visibility_pct: float,
    pedestrian_present: bool,
    animal_present: bool,
    near_miss_count: int,
    driver_response: str,
    connectivity_state: str | None = None,
    warning_mode: str = "on",
    sensor_fault: bool = False,
    gate_distance_m: float | None = None,
    response_check_distance_m: float | None = None,
    response_check_speed_override: float | None = None,
    scenario_name: str = "manual",
    local_hour_override: int | None = None,
) -> dict[str, Any]:
    """Execute one deterministic synthetic vehicle pass through Gates A/B and downstream check."""
    segment = db.get(Segment, segment_id)
    if segment is None:
        raise ValueError(f"Unknown segment_id: {segment_id}")

    node = db.scalar(select(Node).where(Node.segment_id == segment_id))
    if node is None:
        raise ValueError(f"No demo node attached to segment: {segment_id}")

    cfg = get_all_settings(db)
    policy = build_alert_policy(db)
    g_dist = float(gate_distance_m if gate_distance_m is not None else cfg.get("gate_distance_m", 10.0))
    rc_dist = float(
        response_check_distance_m
        if response_check_distance_m is not None
        else cfg.get("response_check_distance_m", 120.0)
    )
    eff_conn = connectivity_state or node.connectivity_state or "online"

    now = datetime.now(timezone.utc)
    window_start = now - timedelta(minutes=policy.repeat_l2_window_min)
    recent_l2_count = int(
        db.scalar(
            select(func.count(VehicleEvent.id)).where(
                VehicleEvent.segment_id == segment_id,
                VehicleEvent.level_2_active.is_(True),
                VehicleEvent.event_time >= window_start,
            )
        )
        or 0
    )

    eff_fault = sensor_fault or (node.sensor_status != "ok" and sensor_fault)
    if eff_fault:
        measured_speed: float | None = None
        elapsed_ms: float | None = None
        gate_a_ts: datetime | None = None
        gate_b_ts: datetime | None = None
        rc_speed: float | None = None
        risk_score: float | None = None
        risk_label = "CAUTION"
        factors_json: dict[str, Any] = {}
        decision = evaluate_alert_state(
            score=None,
            speed_kmh=None,
            speed_limit_kmh=speed_limit_kmh,
            response_check_speed_kmh=None,
            recent_l2_count_in_window=recent_l2_count,
            sensor_fault=True,
            event_time=now,
            last_buzzer_at=node.last_buzzer_at,
            warning_mode=warning_mode,
            policy=policy,
            local_hour_override=local_hour_override,
        )
    else:
        # Compute simulated Gate A -> Gate B timing, then re-derive speed via physics formula
        elapsed_ms = compute_elapsed_ms_from_speed(g_dist, speed_kmh)
        elapsed_sec = elapsed_ms / 1000.0
        measured_speed = round(compute_speed_from_gates(g_dist, elapsed_sec), 1)
        gate_a_ts = now - timedelta(milliseconds=elapsed_ms)
        gate_b_ts = now

        if response_check_speed_override is not None:
            rc_speed = round(response_check_speed_override, 1)
        elif driver_response == "slows":
            # Driver decelerates to at or below the segment speed limit by 100–150 m check
            rc_speed = round(min(measured_speed, speed_limit_kmh - 2.0), 1)
        else:
            # Driver ignores warning and stays above limit
            rc_speed = round(max(measured_speed - 3.0, speed_limit_kmh + 6.0), 1)

        risk_res = calculate_risk_score(
            RiskInput(
                speed_kmh=measured_speed,
                speed_limit_kmh=speed_limit_kmh,
                geometry_type=geometry_type,
                visibility_pct=visibility_pct,
                pedestrian_present=pedestrian_present,
                animal_present=animal_present,
                near_miss_count=near_miss_count,
            ),
            weights=cfg.get("weights"),
            geometry_lookup=cfg.get("geometry_risk"),
            history_norm_count=int(cfg.get("history_norm_count", 3)),
            advisory_min=policy.advisory_min,
            alarm_min=policy.alarm_min,
        )
        risk_score = risk_res.score
        risk_label = risk_res.label
        factors_json = {
            "components": risk_res.components,
            "weighted": risk_res.weighted_contributions,
            "weights": risk_res.weights_used,
            "speed_ratio": risk_res.speed_ratio,
            "history_norm_count": risk_res.history_norm_count,
            "disclaimer": risk_res.disclaimer,
        }

        decision = evaluate_alert_state(
            score=risk_score,
            speed_kmh=measured_speed,
            speed_limit_kmh=speed_limit_kmh,
            response_check_speed_kmh=rc_speed,
            recent_l2_count_in_window=recent_l2_count,
            sensor_fault=False,
            event_time=now,
            last_buzzer_at=node.last_buzzer_at,
            warning_mode=warning_mode,
            policy=policy,
            local_hour_override=local_hour_override,
        )

    event_id = _new_id("EVT")
    anon_vehicle_id = f"ANON-{uuid.uuid4().hex[:6].upper()}"
    event_status = (
        "sensor_fault"
        if decision.sensor_fault
        else (
            "queued_offline"
            if decision.escalation_required and eff_conn == "offline"
            else ("escalated" if decision.escalation_required else ("baseline" if warning_mode == "baseline" else "recorded"))
        )
    )

    event = VehicleEvent(
        id=event_id,
        segment_id=segment_id,
        node_id=node.id,
        event_time=now,
        anon_vehicle_id=anon_vehicle_id,
        scenario_name=scenario_name,
        speed_kmh=measured_speed,
        speed_limit_kmh=speed_limit_kmh,
        gate_distance_m=g_dist,
        gate_a_ts=gate_a_ts,
        gate_b_ts=gate_b_ts,
        elapsed_ms=round(elapsed_ms, 1) if elapsed_ms is not None else None,
        response_check_distance_m=rc_dist,
        response_check_speed_kmh=rc_speed,
        driver_response=driver_response,
        warning_mode=warning_mode,
        risk_score=risk_score,
        risk_label=risk_label,
        factors_json=factors_json,
        alert_level=decision.alert_level,
        level_2_active=decision.level_2_active,
        ignored_warning=decision.ignored_warning,
        extreme_speed=decision.extreme_speed,
        repeat_escalation=decision.repeat_escalation,
        sensor_fault=decision.sensor_fault,
        board_message=decision.board_message,
        strobe_active=decision.strobe_active,
        buzzer_active=decision.buzzer_active,
        buzzer_suppressed_reason=decision.buzzer_suppressed_reason,
        connectivity_state=eff_conn,
        event_status=event_status,
        level_transitions_json=decision.transitions,
        synthetic=True,
    )
    db.add(event)

    # Update node live display / actuator / heartbeat state
    node.connectivity_state = eff_conn
    node.board_message = decision.board_message
    node.strobe_active = decision.strobe_active
    node.buzzer_active = decision.buzzer_active
    if not eff_fault:
        node.heartbeat_at = now
    if decision.buzzer_active:
        node.last_buzzer_at = now

    # Record synthetic telemetry sample
    db.add(
        SensorTelemetry(
            id=_new_id("TEL"),
            node_id=node.id,
            timestamp=now,
            speed_kmh=measured_speed,
            visibility_pct=visibility_pct,
            pedestrian_present=pedestrian_present,
            animal_present=animal_present,
            ldr_lux=round(max(20.0, visibility_pct * 9.5), 1),
            sensor_health="fault" if eff_fault else "ok",
            battery_pct=node.battery_pct,
            synthetic=True,
        )
    )

    alert_dict: dict[str, Any] | None = None
    outbox_dict: dict[str, Any] | None = None

    if decision.escalation_required:
        alert_id = _new_id("ALT")
        is_offline = eff_conn == "offline"
        receipt = None if is_offline else f"SIM-RCPT-{uuid.uuid4().hex[:8].upper()}"
        msg_text = (
            f"[SYNTHETIC DEMO] Level 3 escalation on {segment.name}: "
            f"{measured_speed:.0f} km/h (limit {speed_limit_kmh:.0f}), "
            f"score {risk_score:.1f}/100. Reasons: {'; '.join(decision.escalation_reasons)}"
        )
        alert = Alert(
            id=alert_id,
            event_id=event_id,
            segment_id=segment_id,
            level=3,
            destination_type="panchayat_patrol_simulated",
            message=msg_text,
            state="queued_offline" if is_offline else "simulated_delivered",
            queued_at=now,
            delivered_at=None if is_offline else now,
            delivery_receipt=receipt,
            synthetic=True,
        )
        db.add(alert)
        db.flush()

        alert_dict = {
            "id": alert.id,
            "state": alert.state,
            "destination_type": alert.destination_type,
            "message": alert.message,
            "delivery_receipt": alert.delivery_receipt,
            "synthetic": True,
        }

        if is_offline:
            obx = enqueue_level3_message(
                db,
                alert=alert,
                node_id=node.id,
                payload={
                    "event_id": event_id,
                    "segment_id": segment_id,
                    "segment_name": segment.name,
                    "speed_kmh": measured_speed,
                    "speed_limit_kmh": speed_limit_kmh,
                    "risk_score": risk_score,
                    "reasons": decision.escalation_reasons,
                    "event_time": now.isoformat(),
                    "synthetic": True,
                },
                created_at=now,
            )
            db.flush()
            outbox_dict = {
                "id": obx.id,
                "state": obx.state,
                "message_type": obx.message_type,
                "created_at": obx.created_at.isoformat(),
                "synthetic": True,
            }

    db.commit()
    db.refresh(event)

    log_event(
        logger,
        "simulation_run_completed",
        event_id=event.id,
        segment_id=segment_id,
        alert_level=event.alert_level,
        level_2_active=event.level_2_active,
        risk_score=event.risk_score,
        connectivity_state=eff_conn,
        sensor_fault=eff_fault,
        synthetic=True,
    )

    return {
        "event": {
            "id": event.id,
            "segment_id": event.segment_id,
            "segment_name": segment.name,
            "node_id": event.node_id,
            "node_code": node.node_code,
            "event_time": event.event_time.isoformat(),
            "anon_vehicle_id": event.anon_vehicle_id,
            "scenario_name": event.scenario_name,
            "speed_kmh": event.speed_kmh,
            "speed_limit_kmh": event.speed_limit_kmh,
            "gate_distance_m": event.gate_distance_m,
            "gate_a_ts": event.gate_a_ts.isoformat() if event.gate_a_ts else None,
            "gate_b_ts": event.gate_b_ts.isoformat() if event.gate_b_ts else None,
            "elapsed_ms": event.elapsed_ms,
            "response_check_distance_m": event.response_check_distance_m,
            "response_check_speed_kmh": event.response_check_speed_kmh,
            "driver_response": event.driver_response,
            "warning_mode": event.warning_mode,
            "risk_score": event.risk_score,
            "risk_label": event.risk_label,
            "factors": event.factors_json,
            "alert_level": event.alert_level,
            "level_2_active": event.level_2_active,
            "ignored_warning": event.ignored_warning,
            "extreme_speed": event.extreme_speed,
            "repeat_escalation": event.repeat_escalation,
            "sensor_fault": event.sensor_fault,
            "board_message": event.board_message,
            "strobe_active": event.strobe_active,
            "buzzer_active": event.buzzer_active,
            "buzzer_suppressed_reason": event.buzzer_suppressed_reason,
            "connectivity_state": event.connectivity_state,
            "event_status": event.event_status,
            "level_transitions": event.level_transitions_json,
            "synthetic": True,
        },
        "alert": alert_dict,
        "outbox_message": outbox_dict,
        "escalation_reasons": decision.escalation_reasons,
        "disclaimer": (
            "SYNTHETIC DEMO SIMULATION: Illustrative prototype score (not crash probability). "
            "No real sensor read or SMS/Telegram message transmitted."
        ),
    }
