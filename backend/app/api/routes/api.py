"""FastAPI REST API routes for ROADGUARD AI proof of concept."""

from __future__ import annotations

import csv
import io
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.core.config import settings as env_settings
from app.db.models import (
    Alert,
    EvidenceRun,
    Node,
    OutboxMessage,
    Segment,
    VehicleEvent,
    WorkOrder,
)
from app.db.seed import seed_database
from app.db.session import get_db
from app.schemas.api import (
    ConnectivityUpdateRequest,
    NodeFaultToggleRequest,
    SegmentUpdateRequest,
    SettingsUpdateRequest,
    SimulationRunRequest,
    WorkOrderCreateRequest,
    WorkOrderUpdateRequest,
)
from app.services.device_health_service import compute_node_health_summary
from app.services.evidence_engine import pct_change, summarize_samples
from app.services.outbox_service import replay_pending_outbox
from app.services.risk_engine import RiskInput, calculate_risk_score
from app.services.settings_service import get_all_settings, get_setting, update_settings
from app.services.simulator import SCENARIO_PRESETS, run_simulation
from app.services.work_order_engine import recommend_treatment

router = APIRouter(prefix="/api")


def _serialize_event(evt: VehicleEvent, seg_name: str, node_code: str) -> dict[str, Any]:
    return {
        "id": evt.id,
        "segment_id": evt.segment_id,
        "segment_name": seg_name,
        "node_id": evt.node_id,
        "node_code": node_code,
        "event_time": evt.event_time.isoformat(),
        "anon_vehicle_id": evt.anon_vehicle_id,
        "scenario_name": evt.scenario_name,
        "speed_kmh": evt.speed_kmh,
        "speed_limit_kmh": evt.speed_limit_kmh,
        "gate_distance_m": evt.gate_distance_m,
        "gate_a_ts": evt.gate_a_ts.isoformat() if evt.gate_a_ts else None,
        "gate_b_ts": evt.gate_b_ts.isoformat() if evt.gate_b_ts else None,
        "elapsed_ms": evt.elapsed_ms,
        "response_check_distance_m": evt.response_check_distance_m,
        "response_check_speed_kmh": evt.response_check_speed_kmh,
        "driver_response": evt.driver_response,
        "warning_mode": evt.warning_mode,
        "risk_score": evt.risk_score,
        "risk_label": evt.risk_label,
        "factors": evt.factors_json,
        "alert_level": evt.alert_level,
        "level_2_active": evt.level_2_active,
        "ignored_warning": evt.ignored_warning,
        "extreme_speed": evt.extreme_speed,
        "repeat_escalation": evt.repeat_escalation,
        "sensor_fault": evt.sensor_fault,
        "board_message": evt.board_message,
        "strobe_active": evt.strobe_active,
        "buzzer_active": evt.buzzer_active,
        "buzzer_suppressed_reason": evt.buzzer_suppressed_reason,
        "connectivity_state": evt.connectivity_state,
        "event_status": evt.event_status,
        "level_transitions": evt.level_transitions_json,
        "synthetic": evt.synthetic,
    }


def _segment_current_risk(db: Session, seg: Segment, cfg: dict[str, Any]) -> dict[str, Any]:
    latest_evt = db.scalar(
        select(VehicleEvent)
        .where(VehicleEvent.segment_id == seg.id)
        .order_by(desc(VehicleEvent.event_time))
        .limit(1)
    )
    node = db.scalar(select(Node).where(Node.segment_id == seg.id))
    if latest_evt and latest_evt.risk_score is not None:
        score = latest_evt.risk_score
        label = latest_evt.risk_label
        last_evt_time = latest_evt.event_time.isoformat()
        last_speed = latest_evt.speed_kmh
    elif latest_evt and latest_evt.sensor_fault:
        score = None
        label = "CAUTION"
        last_evt_time = latest_evt.event_time.isoformat()
        last_speed = None
    else:
        r = calculate_risk_score(
            RiskInput(
                speed_kmh=seg.speed_limit_kmh,
                speed_limit_kmh=seg.speed_limit_kmh,
                geometry_type=seg.geometry_type,
                visibility_pct=seg.default_visibility_pct,
                near_miss_count=seg.near_miss_count,
            ),
            weights=cfg.get("weights"),
            geometry_lookup=cfg.get("geometry_risk"),
            history_norm_count=int(cfg.get("history_norm_count", 3)),
        )
        score = r.score
        label = r.label
        last_evt_time = None
        last_speed = None

    l2_l3_count = int(
        db.scalar(
            select(func.count(VehicleEvent.id)).where(
                VehicleEvent.segment_id == seg.id,
                VehicleEvent.alert_level >= 2,
            )
        )
        or 0
    )
    ignored_count = int(
        db.scalar(
            select(func.count(VehicleEvent.id)).where(
                VehicleEvent.segment_id == seg.id,
                VehicleEvent.ignored_warning.is_(True),
            )
        )
        or 0
    )
    rec = recommend_treatment(
        segment_name=seg.name,
        geometry_type=seg.geometry_type,
        speed_limit_kmh=seg.speed_limit_kmh,
        l2_l3_count=l2_l3_count,
        night_violation_ratio=0.6 if seg.default_visibility_pct < 50 else 0.25,
        ignored_warning_count=ignored_count,
        speeds_kmh=[],
    )
    return {
        "id": seg.id,
        "name": seg.name,
        "corridor": seg.corridor,
        "road_type": seg.road_type,
        "geometry_type": seg.geometry_type,
        "speed_limit_kmh": seg.speed_limit_kmh,
        "default_visibility_pct": seg.default_visibility_pct,
        "near_miss_count": seg.near_miss_count,
        "illustrative_lat": seg.illustrative_lat,
        "illustrative_lng": seg.illustrative_lng,
        "schematic_x": seg.schematic_x,
        "schematic_y": seg.schematic_y,
        "enabled": seg.enabled,
        "notes": seg.notes,
        "risk_score": score,
        "risk_label": label,
        "last_event_time": last_evt_time,
        "last_speed_kmh": last_speed,
        "l2_l3_count": l2_l3_count,
        "node_id": node.id if node else None,
        "node_code": node.node_code if node else None,
        "node_connectivity": node.connectivity_state if node else "unknown",
        "node_sensor_status": node.sensor_status if node else "unknown",
        "node_battery_pct": round(node.battery_pct, 1) if node else None,
        "recommended_treatment": rec.proposed_treatment,
        "synthetic": True,
    }


@router.get("/health")
def health_check(db: Session = Depends(get_db)) -> dict[str, Any]:
    segment_count = int(db.scalar(select(func.count(Segment.id))) or 0)
    return {
        "status": "ok",
        "service": env_settings.app_name,
        "mode": env_settings.app_env,
        "database_connected": True,
        "segments_loaded": segment_count,
        "synthetic_demo_only": True,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@router.get("/overview")
def get_overview(
    hours: int = Query(default=24, ge=1, le=720),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    cfg = get_all_settings(db)
    cutoff = datetime.now(timezone.utc) - timedelta(hours=hours)
    segments = list(db.scalars(select(Segment).order_by(Segment.name.asc())))
    nodes = list(db.scalars(select(Node)))
    seg_Summaries = [_segment_current_risk(db, s, cfg) for s in segments]

    period_events = list(
        db.scalars(
            select(VehicleEvent)
            .where(VehicleEvent.event_time >= cutoff)
            .order_by(desc(VehicleEvent.event_time))
        )
    )
    all_recent = list(
        db.scalars(select(VehicleEvent).order_by(desc(VehicleEvent.event_time)).limit(12))
    )

    seg_lookup = {s.id: s.name for s in segments}
    node_lookup = {n.id: n.node_code for n in nodes}

    # Risk distribution buckets
    dist_counts = {"Level 0 (Normal)": 0, "Level 1 (Advisory)": 0, "Level 2 (Alarm)": 0, "Level 3 (Escalation)": 0, "Sensor Fault": 0}
    for e in period_events:
        if e.sensor_fault:
            dist_counts["Sensor Fault"] += 1
        elif e.alert_level >= 3:
            dist_counts["Level 3 (Escalation)"] += 1
        elif e.alert_level == 2:
            dist_counts["Level 2 (Alarm)"] += 1
        elif e.alert_level == 1:
            dist_counts["Level 1 (Advisory)"] += 1
        else:
            dist_counts["Level 0 (Normal)"] += 1

    # Hourly/4-hour bucket trend for chart readability
    buckets: dict[str, dict[str, Any]] = {}
    for e in sorted(period_events, key=lambda x: x.event_time):
        dt = e.event_time
        label = dt.strftime("%H:00") if hours <= 48 else dt.strftime("%m-%d")
        if label not in buckets:
            buckets[label] = {"period": label, "total": 0, "high_risk": 0, "avg_score": 0.0, "_sum": 0.0, "_n": 0}
        buckets[label]["total"] += 1
        if e.alert_level >= 2:
            buckets[label]["high_risk"] += 1
        if e.risk_score is not None:
            buckets[label]["_sum"] += e.risk_score
            buckets[label]["_n"] += 1

    trend = []
    for b in buckets.values():
        avg_s = round(b["_sum"] / b["_n"], 1) if b["_n"] > 0 else 0.0
        trend.append({"period": b["period"], "total": b["total"], "high_risk": b["high_risk"], "avg_score": avg_s})

    pending_wo = int(
        db.scalar(
            select(func.count(WorkOrder.id)).where(
                WorkOrder.status.in_(["Draft", "Awaiting Authority Review", "Approved for Planning"])
            )
        )
        or 0
    )
    queued_outbox = int(
        db.scalar(select(func.count(OutboxMessage.id)).where(OutboxMessage.state == "pending")) or 0
    )
    healthy_nodes = sum(1 for n in nodes if n.connectivity_state == "online" and n.sensor_status == "ok" and n.battery_pct >= 25)
    high_risk_segments = sum(1 for s in seg_Summaries if s["risk_score"] is not None and s["risk_score"] >= 70.0)
    ranked = sorted(
        seg_Summaries,
        key=lambda x: (x["risk_score"] if x["risk_score"] is not None else -1.0),
        reverse=True,
    )
    top_segment = ranked[0] if ranked else None

    return {
        "kpis": {
            "monitored_segments": len(segments),
            "active_nodes": sum(1 for n in nodes if n.connectivity_state == "online"),
            "total_nodes": len(nodes),
            "events_in_period": len(period_events),
            "high_risk_segments": high_risk_segments,
            "pending_work_orders": pending_wo,
            "healthy_nodes": healthy_nodes,
            "device_health_pct": round((healthy_nodes / len(nodes)) * 100) if nodes else 0,
            "queued_outbox": queued_outbox,
        },
        "risk_distribution": [{"name": k, "count": v} for k, v in dist_counts.items()],
        "event_trend": trend,
        "segment_ranking": ranked,
        "top_intervention": (
            {
                "segment_id": top_segment["id"],
                "segment_name": top_segment["name"],
                "risk_score": top_segment["risk_score"],
                "recommended_treatment": top_segment["recommended_treatment"],
                "l2_l3_count": top_segment["l2_l3_count"],
            }
            if top_segment
            else None
        ),
        "recent_events": [
            _serialize_event(e, seg_lookup.get(e.segment_id, e.segment_id), node_lookup.get(e.node_id, e.node_id))
            for e in all_recent
        ],
        "connectivity_global": get_setting(db, "connectivity_global"),
        "synthetic_banner": "DEMO ENVIRONMENT — synthetic telemetry; no live road devices connected",
        "period_hours": hours,
    }


@router.get("/segments")
def list_segments(db: Session = Depends(get_db)) -> dict[str, Any]:
    cfg = get_all_settings(db)
    segments = list(db.scalars(select(Segment).order_by(Segment.name.asc())))
    return {
        "items": [_segment_current_risk(db, s, cfg) for s in segments],
        "synthetic": True,
    }


@router.get("/segments/{segment_id}")
def get_segment_detail(segment_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    seg = db.get(Segment, segment_id)
    if seg is None:
        raise HTTPException(status_code=404, detail=f"Segment '{segment_id}' not found.")
    cfg = get_all_settings(db)
    summary = _segment_current_risk(db, seg, cfg)
    node = db.scalar(select(Node).where(Node.segment_id == seg.id))
    events = list(
        db.scalars(
            select(VehicleEvent)
            .where(VehicleEvent.segment_id == seg.id)
            .order_by(desc(VehicleEvent.event_time))
            .limit(40)
        )
    )
    work_orders = list(
        db.scalars(
            select(WorkOrder)
            .where(WorkOrder.segment_id == seg.id)
            .order_by(desc(WorkOrder.created_at))
        )
    )
    return {
        "segment": summary,
        "events": [_serialize_event(e, seg.name, node.node_code if node else e.node_id) for e in events],
        "work_orders": [
            {
                "id": w.id,
                "title": w.title,
                "status": w.status,
                "proposed_treatment": w.proposed_treatment,
                "violation_count": w.violation_count,
                "created_at": w.created_at.isoformat(),
                "synthetic": w.synthetic,
            }
            for w in work_orders
        ],
        "synthetic": True,
    }


@router.patch("/segments/{segment_id}")
def update_segment(
    segment_id: str,
    payload: SegmentUpdateRequest,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    seg = db.get(Segment, segment_id)
    if seg is None:
        raise HTTPException(status_code=404, detail=f"Segment '{segment_id}' not found.")
    data = payload.model_dump(exclude_unset=True)
    for k, v in data.items():
        setattr(seg, k, v)
    db.commit()
    db.refresh(seg)
    return {"segment": _segment_current_risk(db, seg, get_all_settings(db)), "synthetic": True}


@router.get("/nodes")
def list_nodes(db: Session = Depends(get_db)) -> dict[str, Any]:
    nodes = list(db.scalars(select(Node).order_by(Node.node_code.asc())))
    items = []
    for n in nodes:
        q_count = int(
            db.scalar(
                select(func.count(OutboxMessage.id)).where(
                    OutboxMessage.node_id == n.id,
                    OutboxMessage.state == "pending",
                )
            )
            or 0
        )
        items.append(compute_node_health_summary(n, q_count))
    return {"items": items, "synthetic": True}


@router.patch("/nodes/{node_id}/sensor-fault")
def toggle_node_sensor_fault(
    node_id: str,
    payload: NodeFaultToggleRequest,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    node = db.get(Node, node_id)
    if node is None:
        raise HTTPException(status_code=404, detail=f"Node '{node_id}' not found.")
    node.sensor_status = payload.sensor_status
    if payload.sensor_status == "fault":
        node.board_message = "CAUTION — SENSOR CHECK"
        node.strobe_active = False
        node.buzzer_active = False
        evt = VehicleEvent(
            id=f"EVT-{uuid.uuid4().hex[:8].upper()}",
            segment_id=node.segment_id,
            node_id=node.id,
            event_time=datetime.now(timezone.utc),
            anon_vehicle_id="SYS-DIAG",
            scenario_name="Sensor Fault Fail-Safe",
            speed_kmh=None,
            speed_limit_kmh=db.get(Segment, node.segment_id).speed_limit_kmh if db.get(Segment, node.segment_id) else 40.0,
            gate_distance_m=10.0,
            risk_score=None,
            risk_label="CAUTION",
            factors_json={},
            alert_level=0,
            level_2_active=False,
            sensor_fault=True,
            board_message="CAUTION — SENSOR CHECK",
            strobe_active=False,
            buzzer_active=False,
            buzzer_suppressed_reason="Fail-safe sensor fault mode suppresses audio alarm.",
            connectivity_state=node.connectivity_state,
            event_status="sensor_fault",
            level_transitions_json=[{
                "stage": "sensor_check",
                "level": 0,
                "reason": "Simulated sensor fault enabled — no speed fabricated; static CAUTION active.",
            }],
            synthetic=True,
        )
        db.add(evt)
    else:
        node.board_message = "SPEED OK"
        node.heartbeat_at = datetime.now(timezone.utc)
    db.commit()
    q_count = int(
        db.scalar(
            select(func.count(OutboxMessage.id)).where(
                OutboxMessage.node_id == node.id,
                OutboxMessage.state == "pending",
            )
        )
        or 0
    )
    return {"node": compute_node_health_summary(node, q_count), "synthetic": True}


@router.get("/device-health")
def get_device_health(db: Session = Depends(get_db)) -> dict[str, Any]:
    nodes = list(db.scalars(select(Node).order_by(Node.node_code.asc())))
    segments = {s.id: s.name for s in db.scalars(select(Segment))}
    items = []
    for n in nodes:
        q_count = int(
            db.scalar(
                select(func.count(OutboxMessage.id)).where(
                    OutboxMessage.node_id == n.id,
                    OutboxMessage.state == "pending",
                )
            )
            or 0
        )
        row = compute_node_health_summary(n, q_count)
        row["segment_name"] = segments.get(n.segment_id, n.segment_id)
        items.append(row)
    return {
        "items": items,
        "summary": {
            "total": len(items),
            "healthy": sum(1 for i in items if i["overall_status"] == "healthy"),
            "offline": sum(1 for i in items if i["overall_status"] == "offline"),
            "fault": sum(1 for i in items if i["overall_status"] == "fault"),
            "total_queued_events": sum(int(i["queued_events"]) for i in items),
        },
        "synthetic": True,
    }


@router.get("/events")
def list_events(
    segment_id: str | None = None,
    level: int | None = Query(default=None, ge=0, le=3),
    event_status: str | None = None,
    hours: int | None = Query(default=None, ge=1, le=720),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=200),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    stmt = select(VehicleEvent)
    count_stmt = select(func.count(VehicleEvent.id))

    if segment_id:
        stmt = stmt.where(VehicleEvent.segment_id == segment_id)
        count_stmt = count_stmt.where(VehicleEvent.segment_id == segment_id)
    if level is not None:
        stmt = stmt.where(VehicleEvent.alert_level == level)
        count_stmt = count_stmt.where(VehicleEvent.alert_level == level)
    if event_status:
        stmt = stmt.where(VehicleEvent.event_status == event_status)
        count_stmt = count_stmt.where(VehicleEvent.event_status == event_status)
    if hours is not None:
        cutoff = datetime.now(timezone.utc) - timedelta(hours=hours)
        stmt = stmt.where(VehicleEvent.event_time >= cutoff)
        count_stmt = count_stmt.where(VehicleEvent.event_time >= cutoff)

    total = int(db.scalar(count_stmt) or 0)
    rows = list(
        db.scalars(
            stmt.order_by(desc(VehicleEvent.event_time))
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    )
    seg_lookup = {s.id: s.name for s in db.scalars(select(Segment))}
    node_lookup = {n.id: n.node_code for n in db.scalars(select(Node))}

    return {
        "items": [
            _serialize_event(e, seg_lookup.get(e.segment_id, e.segment_id), node_lookup.get(e.node_id, e.node_id))
            for e in rows
        ],
        "total": total,
        "page": page,
        "page_size": page_size,
        "synthetic": True,
    }


@router.get("/events/export.csv")
def export_events_csv(
    segment_id: str | None = None,
    level: int | None = Query(default=None, ge=0, le=3),
    event_status: str | None = None,
    db: Session = Depends(get_db),
) -> StreamingResponse:
    stmt = select(VehicleEvent)
    if segment_id:
        stmt = stmt.where(VehicleEvent.segment_id == segment_id)
    if level is not None:
        stmt = stmt.where(VehicleEvent.alert_level == level)
    if event_status:
        stmt = stmt.where(VehicleEvent.event_status == event_status)
    rows = list(db.scalars(stmt.order_by(desc(VehicleEvent.event_time)).limit(500)))
    seg_lookup = {s.id: s.name for s in db.scalars(select(Segment))}

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["# SYNTHETIC DEMO DATA — Not real traffic detections or personal data"])
    writer.writerow([
        "event_id", "event_time", "segment_name", "anon_vehicle_id", "speed_kmh",
        "speed_limit_kmh", "gate_distance_m", "elapsed_ms", "response_check_speed_kmh",
        "risk_score", "risk_label", "alert_level", "level_2_active", "ignored_warning",
        "connectivity_state", "event_status", "board_message", "synthetic",
    ])
    for e in rows:
        writer.writerow([
            e.id, e.event_time.isoformat(), seg_lookup.get(e.segment_id, e.segment_id),
            e.anon_vehicle_id, e.speed_kmh if e.speed_kmh is not None else "FAULT",
            e.speed_limit_kmh, e.gate_distance_m, e.elapsed_ms, e.response_check_speed_kmh,
            e.risk_score if e.risk_score is not None else "CAUTION",
            e.risk_label, e.alert_level, e.level_2_active, e.ignored_warning,
            e.connectivity_state, e.event_status, e.board_message, True,
        ])
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="roadguard_synthetic_events.csv"'},
    )


@router.get("/events/{event_id}")
def get_event_detail(event_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    evt = db.get(VehicleEvent, event_id)
    if evt is None:
        raise HTTPException(status_code=404, detail=f"Event '{event_id}' not found.")
    seg = db.get(Segment, evt.segment_id)
    node = db.get(Node, evt.node_id)
    alerts = list(db.scalars(select(Alert).where(Alert.event_id == evt.id)))
    return {
        "event": _serialize_event(evt, seg.name if seg else evt.segment_id, node.node_code if node else evt.node_id),
        "alerts": [
            {
                "id": a.id,
                "level": a.level,
                "destination_type": a.destination_type,
                "message": a.message,
                "state": a.state,
                "queued_at": a.queued_at.isoformat(),
                "delivered_at": a.delivered_at.isoformat() if a.delivered_at else None,
                "delivery_receipt": a.delivery_receipt,
                "synthetic": a.synthetic,
            }
            for a in alerts
        ],
        "synthetic": True,
    }


@router.get("/simulations/presets")
def list_simulation_presets() -> dict[str, Any]:
    return {"presets": SCENARIO_PRESETS, "synthetic": True}


@router.post("/simulations/run")
def run_simulation_endpoint(
    payload: SimulationRunRequest,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    try:
        return run_simulation(db, **payload.model_dump())
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/simulations/reset")
def reset_demo_data(db: Session = Depends(get_db)) -> dict[str, Any]:
    counts = seed_database(db, force_reset=True)
    update_settings(db, {"connectivity_global": {"mode": "online"}})
    return {
        "status": "reset_complete",
        "counts": counts,
        "message": "Synthetic demo database reset to deterministic seed state.",
        "synthetic": True,
    }


@router.get("/alerts")
def list_alerts(
    state: str | None = None,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    stmt = select(Alert)
    if state:
        stmt = stmt.where(Alert.state == state)
    alerts = list(db.scalars(stmt.order_by(desc(Alert.queued_at)).limit(100)))
    seg_lookup = {s.id: s.name for s in db.scalars(select(Segment))}
    outbox = list(db.scalars(select(OutboxMessage).order_by(desc(OutboxMessage.created_at)).limit(100)))
    return {
        "alerts": [
            {
                "id": a.id,
                "event_id": a.event_id,
                "segment_id": a.segment_id,
                "segment_name": seg_lookup.get(a.segment_id, a.segment_id),
                "level": a.level,
                "destination_type": a.destination_type,
                "message": a.message,
                "state": a.state,
                "queued_at": a.queued_at.isoformat(),
                "delivered_at": a.delivered_at.isoformat() if a.delivered_at else None,
                "delivery_receipt": a.delivery_receipt,
                "synthetic": a.synthetic,
            }
            for a in alerts
        ],
        "outbox": [
            {
                "id": o.id,
                "alert_id": o.alert_id,
                "node_id": o.node_id,
                "message_type": o.message_type,
                "payload": o.payload_json,
                "state": o.state,
                "created_at": o.created_at.isoformat(),
                "replayed_at": o.replayed_at.isoformat() if o.replayed_at else None,
                "receipt_code": o.receipt_code,
                "synthetic": o.synthetic,
            }
            for o in outbox
        ],
        "pending_outbox_count": sum(1 for o in outbox if o.state == "pending"),
        "synthetic": True,
    }


@router.get("/work-orders")
def list_work_orders(
    status: str | None = None,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    stmt = select(WorkOrder)
    if status:
        stmt = stmt.where(WorkOrder.status == status)
    rows = list(db.scalars(stmt.order_by(desc(WorkOrder.created_at))))
    seg_lookup = {s.id: s.name for s in db.scalars(select(Segment))}
    return {
        "items": [
            {
                "id": w.id,
                "segment_id": w.segment_id,
                "segment_name": seg_lookup.get(w.segment_id, w.segment_id),
                "title": w.title,
                "trigger_evidence": w.trigger_evidence_json,
                "violation_count": w.violation_count,
                "p85_speed_kmh": w.p85_speed_kmh,
                "peak_period": w.peak_period,
                "proposed_treatment": w.proposed_treatment,
                "rationale": w.rationale,
                "review_notes": w.review_notes,
                "status": w.status,
                "created_at": w.created_at.isoformat(),
                "updated_at": w.updated_at.isoformat(),
                "synthetic": w.synthetic,
            }
            for w in rows
        ],
        "synthetic": True,
        "disclaimer": "Planning and review workflow only — this application does NOT authorise roadside construction.",
    }


@router.post("/work-orders")
def create_work_order(
    payload: WorkOrderCreateRequest,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    seg = db.get(Segment, payload.segment_id)
    if seg is None:
        raise HTTPException(status_code=404, detail=f"Segment '{payload.segment_id}' not found.")

    events = list(
        db.scalars(select(VehicleEvent).where(VehicleEvent.segment_id == seg.id))
    )
    speeds = [e.speed_kmh for e in events if e.speed_kmh is not None]
    l2_l3 = sum(1 for e in events if e.alert_level >= 2)
    ignored = sum(1 for e in events if e.ignored_warning)
    low_vis_ratio = 0.6 if seg.default_visibility_pct < 50 else 0.35

    rec = recommend_treatment(
        segment_name=seg.name,
        geometry_type=seg.geometry_type,
        speed_limit_kmh=seg.speed_limit_kmh,
        l2_l3_count=l2_l3,
        night_violation_ratio=low_vis_ratio,
        ignored_warning_count=ignored,
        speeds_kmh=speeds,
    )
    stats = summarize_samples(speeds)
    p85 = float(stats["p85_kmh"]) if len(speeds) >= 5 else None

    now = datetime.now(timezone.utc)
    wo = WorkOrder(
        id=f"WO-{uuid.uuid4().hex[:6].upper()}",
        segment_id=seg.id,
        title=rec.title,
        trigger_evidence_json={
            "trigger_summary": rec.trigger_summary,
            "sample_count": len(speeds),
            "l2_l3_count": l2_l3,
            "ignored_warning_count": ignored,
            "synthetic": True,
        },
        violation_count=l2_l3,
        p85_speed_kmh=p85,
        peak_period=rec.peak_period,
        proposed_treatment=payload.proposed_treatment or rec.proposed_treatment,
        rationale=rec.rationale,
        review_notes=payload.review_notes or rec.review_notes,
        status="Draft",
        created_at=now,
        updated_at=now,
        synthetic=True,
    )
    db.add(wo)
    db.commit()
    db.refresh(wo)
    return {
        "work_order": {
            "id": wo.id,
            "segment_id": wo.segment_id,
            "segment_name": seg.name,
            "title": wo.title,
            "trigger_evidence": wo.trigger_evidence_json,
            "violation_count": wo.violation_count,
            "p85_speed_kmh": wo.p85_speed_kmh,
            "peak_period": wo.peak_period,
            "proposed_treatment": wo.proposed_treatment,
            "rationale": wo.rationale,
            "review_notes": wo.review_notes,
            "status": wo.status,
            "created_at": wo.created_at.isoformat(),
            "updated_at": wo.updated_at.isoformat(),
            "synthetic": True,
        }
    }


@router.patch("/work-orders/{work_order_id}")
def update_work_order(
    work_order_id: str,
    payload: WorkOrderUpdateRequest,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    wo = db.get(WorkOrder, work_order_id)
    if wo is None:
        raise HTTPException(status_code=404, detail=f"Work order '{work_order_id}' not found.")
    data = payload.model_dump(exclude_unset=True)
    for k, v in data.items():
        setattr(wo, k, v)
    wo.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(wo)
    seg = db.get(Segment, wo.segment_id)
    return {
        "work_order": {
            "id": wo.id,
            "segment_id": wo.segment_id,
            "segment_name": seg.name if seg else wo.segment_id,
            "title": wo.title,
            "status": wo.status,
            "proposed_treatment": wo.proposed_treatment,
            "rationale": wo.rationale,
            "review_notes": wo.review_notes,
            "updated_at": wo.updated_at.isoformat(),
            "synthetic": True,
        }
    }


@router.get("/evidence/summary")
def get_evidence_summary(
    segment_id: str | None = None,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    runs = list(db.scalars(select(EvidenceRun)))
    segments = {s.id: s for s in db.scalars(select(Segment))}
    if segment_id:
        runs = [r for r in runs if r.segment_id == segment_id]

    grouped: dict[str, dict[str, EvidenceRun]] = {}
    for r in runs:
        grouped.setdefault(r.segment_id, {})[r.cohort] = r

    comparisons = []
    all_base: list[float] = []
    all_intv: list[float] = []

    for seg_id, pair in grouped.items():
        seg = segments.get(seg_id)
        base = pair.get("baseline")
        intv = pair.get("intervention")
        if not base or not intv:
            continue
        all_base.extend(float(x) for x in base.speed_samples_json)
        all_intv.extend(float(x) for x in intv.speed_samples_json)
        comparisons.append({
            "segment_id": seg_id,
            "segment_name": seg.name if seg else seg_id,
            "speed_limit_kmh": seg.speed_limit_kmh if seg else 40.0,
            "baseline": {
                "sample_count": base.sample_count,
                "mean_kmh": base.mean_kmh,
                "median_kmh": base.median_kmh,
                "p85_kmh": base.p85_kmh,
                "samples": base.speed_samples_json,
            },
            "intervention": {
                "sample_count": intv.sample_count,
                "mean_kmh": intv.mean_kmh,
                "median_kmh": intv.median_kmh,
                "p85_kmh": intv.p85_kmh,
                "samples": intv.speed_samples_json,
            },
            "change_pct": {
                "mean": pct_change(base.mean_kmh, intv.mean_kmh),
                "median": pct_change(base.median_kmh, intv.median_kmh),
                "p85": pct_change(base.p85_kmh, intv.p85_kmh),
            },
            "synthetic": True,
        })

    base_agg = summarize_samples(all_base)
    intv_agg = summarize_samples(all_intv)

    return {
        "aggregate": {
            "baseline": base_agg,
            "intervention": intv_agg,
            "change_pct": {
                "mean": pct_change(float(base_agg["mean_kmh"]), float(intv_agg["mean_kmh"])),
                "median": pct_change(float(base_agg["median_kmh"]), float(intv_agg["median_kmh"])),
                "p85": pct_change(float(base_agg["p85_kmh"]), float(intv_agg["p85_kmh"])),
            },
        },
        "comparisons": comparisons,
        "formula": "percent_change = ((intervention_metric - baseline_metric) / baseline_metric) * 100",
        "disclaimer": (
            "SYNTHETIC / DEMO DATA ONLY: Simulated cohorts are for software demonstration. "
            "This is NOT field evidence and cannot support any claim of real crash reduction."
        ),
        "synthetic": True,
    }


@router.get("/evidence/export.csv")
def export_evidence_csv(
    segment_id: str | None = None,
    db: Session = Depends(get_db),
) -> StreamingResponse:
    runs = list(db.scalars(select(EvidenceRun)))
    if segment_id:
        runs = [r for r in runs if r.segment_id == segment_id]
    segments = {s.id: s.name for s in db.scalars(select(Segment))}

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["# SYNTHETIC / DEMO DATA — Not field evidence; cannot support crash-reduction claims"])
    writer.writerow(["run_id", "segment_name", "cohort", "sample_count", "mean_kmh", "median_kmh", "p85_kmh", "synthetic"])
    for r in runs:
        writer.writerow([
            r.id, segments.get(r.segment_id, r.segment_id), r.cohort,
            r.sample_count, r.mean_kmh, r.median_kmh, r.p85_kmh, True,
        ])
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="roadguard_synthetic_evidence.csv"'},
    )


@router.get("/settings")
def read_settings(db: Session = Depends(get_db)) -> dict[str, Any]:
    return {
        "settings": get_all_settings(db),
        "disclaimer": (
            "All weights, thresholds, lookup values, cooldowns, and rolling windows are "
            "editable prototype assumptions — not scientifically validated coefficients."
        ),
    }


@router.patch("/settings")
def patch_settings(
    payload: SettingsUpdateRequest,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    updates = payload.model_dump(exclude_none=True)
    updated = update_settings(db, updates)
    return {"settings": updated, "status": "updated"}


@router.get("/connectivity")
def get_connectivity(db: Session = Depends(get_db)) -> dict[str, Any]:
    global_cfg = get_setting(db, "connectivity_global")
    pending = int(
        db.scalar(select(func.count(OutboxMessage.id)).where(OutboxMessage.state == "pending")) or 0
    )
    return {
        "mode": global_cfg.get("mode", "online"),
        "pending_outbox_count": pending,
        "local_server_reachable": True,
        "note": "Simulated node-to-cloud connectivity only; does not represent a real GSM/LoRa link.",
    }


@router.patch("/connectivity")
def set_connectivity(
    payload: ConnectivityUpdateRequest,
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    replayed_count = 0
    replayed_ids: list[str] = []

    if payload.node_id:
        node = db.get(Node, payload.node_id)
        if node is None:
            raise HTTPException(status_code=404, detail=f"Node '{payload.node_id}' not found.")
        node.connectivity_state = payload.mode
        if payload.mode == "online":
            replayed = replay_pending_outbox(db, node_id=node.id)
            replayed_count = len(replayed)
            replayed_ids = [m.id for m in replayed]
        db.commit()
    else:
        update_settings(db, {"connectivity_global": {"mode": payload.mode}})
        nodes = list(db.scalars(select(Node)))
        for n in nodes:
            n.connectivity_state = payload.mode
        if payload.mode == "online":
            replayed = replay_pending_outbox(db)
            replayed_count = len(replayed)
            replayed_ids = [m.id for m in replayed]
        db.commit()

    pending = int(
        db.scalar(select(func.count(OutboxMessage.id)).where(OutboxMessage.state == "pending")) or 0
    )
    return {
        "mode": payload.mode,
        "replayed_count": replayed_count,
        "replayed_message_ids": replayed_ids,
        "pending_outbox_count": pending,
        "simulated_delivery_note": (
            f"Simulated replay delivered {replayed_count} queued Level 3 message(s). "
            "No real SMS/Telegram/radio message was sent."
            if replayed_count > 0
            else "No queued Level 3 messages required replay."
        ),
    }


@router.get("/map-data")
def get_map_data(db: Session = Depends(get_db)) -> dict[str, Any]:
    cfg = get_all_settings(db)
    segments = list(db.scalars(select(Segment).order_by(Segment.name.asc())))
    return {
        "segments": [_segment_current_risk(db, s, cfg) for s in segments],
        "connectivity_global": get_setting(db, "connectivity_global"),
        "coordinates_disclaimer": (
            "Illustrative demo coordinates only — NOT real crash locations or active roadside deployments."
        ),
        "synthetic": True,
    }
