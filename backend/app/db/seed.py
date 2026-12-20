"""Deterministic synthetic seed data for ROADGUARD AI proof of concept.

Every record is explicitly synthetic=True and coordinates are illustrative demo points only.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.db.models import (
    Alert,
    Base,
    EvidenceRun,
    Node,
    OutboxMessage,
    Segment,
    SensorTelemetry,
    VehicleEvent,
    WorkOrder,
)
from app.services.evidence_engine import summarize_samples
from app.services.risk_engine import (
    RiskInput,
    calculate_risk_score,
    compute_elapsed_ms_from_speed,
)
from app.services.settings_service import ensure_default_settings

DEMO_SEGMENTS = [
    {
        "id": "seg-village-xing",
        "name": "Kaveri Village Crossing",
        "corridor": "SH-Demo Rural Link 14",
        "road_type": "Rural Market & School Crossing",
        "geometry_type": "village_crossing",
        "speed_limit_kmh": 40.0,
        "default_visibility_pct": 65.0,
        "near_miss_count": 2,
        "illustrative_lat": 18.618,
        "illustrative_lng": 73.762,
        "schematic_x": 30.0,
        "schematic_y": 54.0,
        "notes": "Illustrative demo segment featuring weekly market footfall and bus stop conflict zone.",
    },
    {
        "id": "seg-blind-curve",
        "name": "Nandi Bend Blind Curve",
        "corridor": "MDR-Demo Ridge Section",
        "road_type": "Two-Lane Rural Curve",
        "geometry_type": "blind_curve",
        "speed_limit_kmh": 35.0,
        "default_visibility_pct": 35.0,
        "near_miss_count": 3,
        "illustrative_lat": 18.634,
        "illustrative_lng": 73.788,
        "schematic_x": 58.0,
        "schematic_y": 28.0,
        "notes": "Illustrative demo segment representing dense vegetation sightline obstruction.",
    },
    {
        "id": "seg-highway-straight",
        "name": "Tala Highway Straight",
        "corridor": "NH-Demo Approach Km 4",
        "road_type": "Rural Highway Approach",
        "geometry_type": "straight",
        "speed_limit_kmh": 60.0,
        "default_visibility_pct": 92.0,
        "near_miss_count": 0,
        "illustrative_lat": 18.604,
        "illustrative_lng": 73.738,
        "schematic_x": 16.0,
        "schematic_y": 72.0,
        "notes": "Illustrative straight highway reference segment for baseline comparisons.",
    },
    {
        "id": "seg-steep-descent",
        "name": "Banyan Ghat Steep Descent",
        "corridor": "MDR-Demo Ridge Section",
        "road_type": "Hill Descent Corridor",
        "geometry_type": "steep_descent",
        "speed_limit_kmh": 40.0,
        "default_visibility_pct": 55.0,
        "near_miss_count": 1,
        "illustrative_lat": 18.647,
        "illustrative_lng": 73.814,
        "schematic_x": 79.0,
        "schematic_y": 40.0,
        "notes": "Illustrative downhill approach with heavy goods and agricultural tractor traffic.",
    },
    {
        "id": "seg-canal-crossing",
        "name": "Devpur Canal Crossing",
        "corridor": "SH-Demo Rural Link 14",
        "road_type": "Hamlet Cattle Crossing",
        "geometry_type": "village_crossing",
        "speed_limit_kmh": 40.0,
        "default_visibility_pct": 70.0,
        "near_miss_count": 1,
        "illustrative_lat": 18.624,
        "illustrative_lng": 73.802,
        "schematic_x": 66.0,
        "schematic_y": 66.0,
        "notes": "Illustrative rural crossing with dusk livestock movement.",
    },
    {
        "id": "seg-north-bridge",
        "name": "Suryapur Culvert Bend",
        "corridor": "VL-Demo Feeder Road",
        "road_type": "Single-Track Bridge Approach",
        "geometry_type": "blind_curve",
        "speed_limit_kmh": 30.0,
        "default_visibility_pct": 48.0,
        "near_miss_count": 2,
        "illustrative_lat": 18.640,
        "illustrative_lng": 73.752,
        "schematic_x": 42.0,
        "schematic_y": 24.0,
        "notes": "Illustrative narrow culvert curve with occasional fog and low night lighting.",
    },
]

DEMO_NODES = [
    ("node-01", "seg-village-xing", "RG-NODE-01", "online", 88.0, True, 16.4, "ok", "sealed", 18),
    ("node-02", "seg-blind-curve", "RG-NODE-02", "online", 74.0, True, 13.8, "ok", "sealed", 32),
    ("node-03", "seg-highway-straight", "RG-NODE-03", "online", 96.0, True, 19.2, "ok", "sealed", 12),
    ("node-04", "seg-steep-descent", "RG-NODE-04", "online", 62.0, False, 0.0, "ok", "sealed", 65),
    ("node-05", "seg-canal-crossing", "RG-NODE-05", "offline", 51.0, True, 9.6, "ok", "sealed", 420),
    ("node-06", "seg-north-bridge", "RG-NODE-06", "online", 81.0, True, 14.1, "fault", "sealed", 24),
]

# Deterministic synthetic speed samples (km/h) for Evidence Mode
SYNTHETIC_EVIDENCE_COHORTS: dict[str, dict[str, list[float]]] = {
    "seg-village-xing": {
        "baseline": [54, 62, 58, 67, 71, 63, 59, 66, 74, 60, 56, 68, 64, 72, 57, 61, 69, 55, 76, 65, 62, 70, 58, 64],
        "intervention": [41, 44, 39, 46, 48, 42, 38, 45, 51, 40, 39, 47, 43, 49, 37, 42, 46, 38, 52, 44, 41, 45, 40, 43],
    },
    "seg-blind-curve": {
        "baseline": [49, 54, 52, 58, 61, 55, 50, 57, 63, 53, 48, 59, 56, 60, 51, 54, 58, 47, 62, 55],
        "intervention": [36, 39, 34, 41, 43, 37, 35, 40, 44, 38, 34, 41, 39, 42, 35, 37, 40, 33, 43, 38],
    },
    "seg-steep-descent": {
        "baseline": [52, 57, 60, 55, 64, 58, 53, 61, 66, 56, 54, 59, 62, 57, 51, 60],
        "intervention": [42, 45, 47, 43, 49, 44, 40, 46, 50, 43, 41, 45, 47, 44, 40, 46],
    },
}


def seed_database(db: Session, *, force_reset: bool = False) -> dict[str, int]:
    """Seed repeatable synthetic demo data. When force_reset=True, wipes existing rows first."""
    if force_reset:
        for model in (
            OutboxMessage,
            Alert,
            VehicleEvent,
            SensorTelemetry,
            WorkOrder,
            EvidenceRun,
            Node,
            Segment,
        ):
            db.query(model).delete()
        db.commit()

    ensure_default_settings(db)

    if not force_reset and db.query(Segment).count() > 0:
        return {
            "segments": db.query(Segment).count(),
            "nodes": db.query(Node).count(),
            "events": db.query(VehicleEvent).count(),
            "work_orders": db.query(WorkOrder).count(),
            "evidence_runs": db.query(EvidenceRun).count(),
        }

    now = datetime.now(timezone.utc)

    for seg in DEMO_SEGMENTS:
        db.add(Segment(**seg, enabled=True, synthetic=True))
    db.flush()

    for node_id, seg_id, code, conn, batt, solar, watts, s_status, tamper, hb_age in DEMO_NODES:
        board_msg = "CAUTION — SENSOR CHECK" if s_status != "ok" else "SPEED OK"
        db.add(
            Node(
                id=node_id,
                segment_id=seg_id,
                node_code=code,
                connectivity_state=conn,
                battery_pct=batt,
                solar_charging=solar,
                solar_watts=watts,
                sensor_status=s_status,
                tamper_state=tamper,
                firmware_version="esp32-poc-0.4.2",
                heartbeat_at=now - timedelta(seconds=hb_age),
                last_buzzer_at=None,
                board_message=board_msg,
                strobe_active=False,
                buzzer_active=False,
                synthetic=True,
            )
        )
    db.flush()

    # Seed realistic deterministic synthetic telemetry snapshots
    for idx, (node_id, seg_id, _code, _conn, batt, _solar, _watts, s_status, _tamper, hb_age) in enumerate(DEMO_NODES):
        seg_row = db.get(Segment, seg_id)
        if not seg_row:
            continue
        for step in range(4):
            ts = now - timedelta(minutes=(step * 45 + idx * 5))
            speed = None if s_status != "ok" else round(seg_row.speed_limit_kmh + (step - 1) * 6.5, 1)
            db.add(
                SensorTelemetry(
                    id=f"TEL-{idx+1:02d}-{step+1:02d}",
                    node_id=node_id,
                    timestamp=ts,
                    speed_kmh=speed,
                    visibility_pct=seg_row.default_visibility_pct,
                    pedestrian_present=(seg_id == "seg-village-xing" and step == 1),
                    animal_present=(seg_id == "seg-canal-crossing" and step == 2),
                    ldr_lux=180.0 if seg_row.default_visibility_pct < 50 else 720.0,
                    sensor_health=s_status,
                    battery_pct=round(max(20.0, batt - step * 1.2), 1),
                    synthetic=True,
                )
            )

    # Seed deterministic historical synthetic events (spread over past 24 hours so trends look credible)
    seeded_events_spec = [
        # (id, seg_id, node_id, minutes_ago, speed, vis, ped, animal, near_miss, resp_speed, driver_resp, scenario, warn_mode, conn, fault)
        ("EVT-SEED-001", "seg-highway-straight", "node-03", 1320, 56.0, 95.0, False, False, 0, 54.0, "slows", "Normal Highway", "on", "online", False),
        ("EVT-SEED-002", "seg-village-xing", "node-01", 1180, 62.0, 75.0, False, False, 2, 38.0, "slows", "Advisory Responded", "on", "online", False),
        ("EVT-SEED-003", "seg-blind-curve", "node-02", 1020, 58.0, 28.0, False, False, 3, 52.0, "ignores", "Night Blind Curve", "on", "online", False),
        ("EVT-SEED-004", "seg-steep-descent", "node-04", 890, 54.0, 60.0, False, False, 1, 46.0, "ignores", "Driver Ignores Warning", "on", "online", False),
        ("EVT-SEED-005", "seg-canal-crossing", "node-05", 760, 61.0, 45.0, False, True, 1, 55.0, "ignores", "Pedestrian/Cattle Crossing", "on", "offline", False),
        ("EVT-SEED-006", "seg-village-xing", "node-01", 610, 74.0, 32.0, True, False, 2, 64.0, "ignores", "Overspeeding at Village Crossing", "on", "online", False),
        ("EVT-SEED-007", "seg-highway-straight", "node-03", 480, 64.0, 88.0, False, False, 0, 58.0, "slows", "Normal Highway", "on", "online", False),
        ("EVT-SEED-008", "seg-blind-curve", "node-02", 360, 56.0, 22.0, True, False, 3, 49.0, "ignores", "Night Blind Curve", "on", "online", False),
        ("EVT-SEED-009", "seg-north-bridge", "node-06", 290, None, 48.0, False, False, 2, None, "slows", "Sensor Fault Check", "on", "online", True),
        ("EVT-SEED-010", "seg-steep-descent", "node-04", 210, 63.0, 50.0, False, False, 1, 51.0, "ignores", "Extreme Descent Speed", "on", "online", False),
        ("EVT-SEED-011", "seg-village-xing", "node-01", 125, 58.0, 68.0, False, False, 2, 39.0, "slows", "Advisory Responded", "on", "online", False),
        ("EVT-SEED-012", "seg-canal-crossing", "node-05", 72, 64.0, 40.0, False, True, 1, 59.0, "ignores", "Node Offline Escalation", "on", "offline", False),
        ("EVT-SEED-013", "seg-blind-curve", "node-02", 42, 61.0, 25.0, False, False, 3, 55.0, "ignores", "Night Blind Curve", "on", "online", False),
        ("EVT-SEED-014", "seg-village-xing", "node-01", 18, 78.0, 20.0, True, False, 2, 68.0, "ignores", "Worked Example: Village 78 vs 40", "on", "online", False),
    ]

    for idx, spec in enumerate(seeded_events_spec, start=1):
        (
            eid, seg_id, node_id, mins_ago, spd, vis, ped, animal, nm,
            resp_spd, drv_resp, scen, w_mode, conn, is_fault,
        ) = spec
        seg_row = db.get(Segment, seg_id)
        assert seg_row is not None
        evt_time = now - timedelta(minutes=mins_ago)
        gate_dist = 10.0

        if is_fault or spd is None:
            evt = VehicleEvent(
                id=eid,
                segment_id=seg_id,
                node_id=node_id,
                event_time=evt_time,
                anon_vehicle_id=f"ANON-{idx:04d}",
                scenario_name=scen,
                speed_kmh=None,
                speed_limit_kmh=seg_row.speed_limit_kmh,
                gate_distance_m=gate_dist,
                gate_a_ts=None,
                gate_b_ts=None,
                elapsed_ms=None,
                response_check_distance_m=120.0,
                response_check_speed_kmh=None,
                driver_response=drv_resp,
                warning_mode=w_mode,
                risk_score=None,
                risk_label="CAUTION",
                factors_json={},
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
                connectivity_state=conn,
                event_status="sensor_fault",
                level_transitions_json=[{
                    "stage": "sensor_check",
                    "level": 0,
                    "reason": "Seeded synthetic optical gate fault — fail-safe CAUTION state active.",
                }],
                synthetic=True,
            )
            db.add(evt)
            continue

        elapsed_ms = compute_elapsed_ms_from_speed(gate_dist, spd)
        gate_a_ts = evt_time - timedelta(milliseconds=elapsed_ms)
        r = calculate_risk_score(
            RiskInput(
                speed_kmh=spd,
                speed_limit_kmh=seg_row.speed_limit_kmh,
                geometry_type=seg_row.geometry_type,
                visibility_pct=vis,
                pedestrian_present=ped,
                animal_present=animal,
                near_miss_count=nm,
            )
        )
        extreme = (spd / seg_row.speed_limit_kmh) >= 1.5
        ignored = resp_spd is not None and resp_spd > seg_row.speed_limit_kmh
        base_lvl = 2 if (r.score >= 70.0 or (r.score >= 40.0 and ignored)) else (1 if r.score >= 40.0 else 0)
        lvl = 3 if extreme else base_lvl
        l2_active = base_lvl >= 2
        if r.score >= 40.0 and not ignored and resp_spd is not None and resp_spd <= seg_row.speed_limit_kmh:
            b_msg = "THANK YOU"
        elif l2_active:
            b_msg = f"{round(spd)} KM/H | LIMIT {round(seg_row.speed_limit_kmh)} | DANGER AHEAD"
        elif lvl == 1:
            b_msg = f"{round(spd)} KM/H | LIMIT {round(seg_row.speed_limit_kmh)} | SLOW DOWN"
        else:
            b_msg = f"{round(spd)} KM/H | LIMIT {round(seg_row.speed_limit_kmh)} | SAFE"

        transitions = [{
            "stage": "approach_gates",
            "level": 2 if r.score >= 70 else (1 if r.score >= 40 else 0),
            "reason": f"Seeded synthetic approach score {r.score:.1f}/100.",
        }]
        if ignored:
            transitions.append({
                "stage": "response_check",
                "level": 2,
                "reason": f"Downstream speed {resp_spd:.0f} > {seg_row.speed_limit_kmh:.0f} km/h limit.",
            })
        if extreme:
            transitions.append({
                "stage": "escalation",
                "level": 3,
                "reason": f"Additive Level 3: speed {spd:.0f} >= 1.5x limit ({seg_row.speed_limit_kmh:.0f} km/h).",
            })

        evt = VehicleEvent(
            id=eid,
            segment_id=seg_id,
            node_id=node_id,
            event_time=evt_time,
            anon_vehicle_id=f"ANON-{idx:04d}",
            scenario_name=scen,
            speed_kmh=spd,
            speed_limit_kmh=seg_row.speed_limit_kmh,
            gate_distance_m=gate_dist,
            gate_a_ts=gate_a_ts,
            gate_b_ts=evt_time,
            elapsed_ms=round(elapsed_ms, 1),
            response_check_distance_m=120.0,
            response_check_speed_kmh=resp_spd,
            driver_response=drv_resp,
            warning_mode=w_mode,
            risk_score=r.score,
            risk_label=r.label,
            factors_json={
                "components": r.components,
                "weighted": r.weighted_contributions,
                "weights": r.weights_used,
            },
            alert_level=lvl,
            level_2_active=l2_active,
            ignored_warning=ignored,
            extreme_speed=extreme,
            repeat_escalation=False,
            sensor_fault=False,
            board_message=b_msg,
            strobe_active=l2_active,
            buzzer_active=l2_active and (vis > 30),
            buzzer_suppressed_reason=None,
            connectivity_state=conn,
            event_status="queued_offline" if (lvl == 3 and conn == "offline") else ("escalated" if lvl == 3 else "recorded"),
            level_transitions_json=transitions,
            synthetic=True,
        )
        db.add(evt)
        db.flush()

        if lvl == 3:
            alert_id = f"ALT-SEED-{idx:03d}"
            is_offline = conn == "offline"
            alert = Alert(
                id=alert_id,
                event_id=eid,
                segment_id=seg_id,
                level=3,
                destination_type="panchayat_patrol_simulated",
                message=(
                    f"[SYNTHETIC DEMO] Level 3 escalation on {seg_row.name}: "
                    f"{spd:.0f} km/h (limit {seg_row.speed_limit_kmh:.0f}), score {r.score:.1f}/100."
                ),
                state="queued_offline" if is_offline else "simulated_delivered",
                queued_at=evt_time,
                delivered_at=None if is_offline else evt_time + timedelta(seconds=2),
                delivery_receipt=None if is_offline else f"SIM-RCPT-SEED{idx:03d}",
                synthetic=True,
            )
            db.add(alert)
            db.flush()
            if is_offline:
                db.add(
                    OutboxMessage(
                        id=f"OBX-SEED-{idx:03d}",
                        alert_id=alert_id,
                        node_id=node_id,
                        message_type="level3_escalation_simulated",
                        payload_json={
                            "segment_id": seg_id,
                            "segment_name": seg_row.name,
                            "speed_kmh": spd,
                            "speed_limit_kmh": seg_row.speed_limit_kmh,
                            "risk_score": r.score,
                            "event_time": evt_time.isoformat(),
                            "synthetic": True,
                        },
                        state="pending",
                        created_at=evt_time,
                        replayed_at=None,
                        receipt_code=None,
                        synthetic=True,
                    )
                )

    # Seed Evidence Runs (synthetic cohorts only)
    for seg_id, cohorts in SYNTHETIC_EVIDENCE_COHORTS.items():
        for cohort_name, samples in cohorts.items():
            stats = summarize_samples(samples)
            db.add(
                EvidenceRun(
                    id=f"EVD-{seg_id}-{cohort_name}",
                    segment_id=seg_id,
                    cohort=cohort_name,
                    label=f"Synthetic {cohort_name.title()} Cohort ({'Warnings OFF' if cohort_name == 'baseline' else 'Warnings ON'})",
                    speed_samples_json=samples,
                    sample_count=int(stats["sample_count"]),
                    mean_kmh=float(stats["mean_kmh"]),
                    median_kmh=float(stats["median_kmh"]),
                    p85_kmh=float(stats["p85_kmh"]),
                    created_at=now - timedelta(days=3 if cohort_name == "baseline" else 1),
                    synthetic=True,
                )
            )

    # Seed Work Orders (planning/review workflow only)
    db.add_all([
        WorkOrder(
            id="WO-DEMO-101",
            segment_id="seg-village-xing",
            title="Kaveri Village Crossing: Rumble strips",
            trigger_evidence_json={
                "trigger_summary": "2 L2/L3 alerts, 1 ignored advisory, 50% night/low-vis",
                "sample_count": 24,
                "synthetic": True,
            },
            violation_count=4,
            p85_speed_kmh=70.6,
            peak_period="Evening / low visibility (17:00–21:00)",
            proposed_treatment="Rumble strips + speed breaker (subject to engineering approval)",
            rationale="Synthetic village-crossing telemetry indicates repeated extreme approaches and vulnerable-user conflict risk.",
            review_notes="Planning draft only. Does not authorise construction; requires PWD and panchayat engineering review.",
            status="Awaiting Authority Review",
            created_at=now - timedelta(days=2),
            updated_at=now - timedelta(days=1),
            synthetic=True,
        ),
        WorkOrder(
            id="WO-DEMO-102",
            segment_id="seg-blind-curve",
            title="Nandi Bend Blind Curve: Reflective chevron markings",
            trigger_evidence_json={
                "trigger_summary": "3 L2/L3 alerts, 3 ignored advisories, 100% night/low-vis",
                "sample_count": 20,
                "synthetic": True,
            },
            violation_count=5,
            p85_speed_kmh=59.3,
            peak_period="Night / low visibility (19:00–05:00)",
            proposed_treatment="Reflective chevron markings & vegetation/visibility clearance",
            rationale="Low visibility dominates synthetic risk score at this blind curve; sightline clearance proposed before physical calming.",
            review_notes="Planning draft only. Requires sight-distance survey and road-authority placement sign-off.",
            status="Draft",
            created_at=now - timedelta(days=1),
            updated_at=now - timedelta(hours=8),
            synthetic=True,
        ),
    ])

    db.commit()
    return {
        "segments": db.query(Segment).count(),
        "nodes": db.query(Node).count(),
        "events": db.query(VehicleEvent).count(),
        "work_orders": db.query(WorkOrder).count(),
        "evidence_runs": db.query(EvidenceRun).count(),
    }
