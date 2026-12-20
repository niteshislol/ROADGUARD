"""End-to-end FastAPI API integration tests using an isolated temporary SQLite database."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.db.models import Base
from app.db.seed import seed_database
from app.db.session import get_db
from app.main import app


@pytest.fixture()
def client(tmp_path: Path):
    db_file = tmp_path / "test_roadguard.db"
    test_engine = create_engine(f"sqlite:///{db_file}", connect_args={"check_same_thread": False})
    TestSession = sessionmaker(bind=test_engine, autoflush=False, autocommit=False, expire_on_commit=False)
    Base.metadata.create_all(bind=test_engine)

    with TestSession() as db:
        seed_database(db, force_reset=True)

    def _override_get_db():
        with TestSession() as session:
            yield session

    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
    test_engine.dispose()


def test_health_and_overview(client: TestClient) -> None:
    h = client.get("/api/health")
    assert h.status_code == 200
    assert h.json()["synthetic_demo_only"] is True

    ov = client.get("/api/overview")
    assert ov.status_code == 200
    data = ov.json()
    assert data["kpis"]["monitored_segments"] == 6
    assert "DEMO ENVIRONMENT" in data["synthetic_banner"]


def test_village_crossing_78_vs_40_end_to_end_and_work_order(client: TestClient) -> None:
    res = client.post(
        "/api/simulations/run",
        json={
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
            "scenario_name": "Overspeeding at Village Crossing",
        },
    )
    assert res.status_code == 200
    body = res.json()
    evt = body["event"]
    assert evt["risk_score"] == 82.0
    assert evt["risk_label"] == "HIGH RISK"
    assert evt["level_2_active"] is True
    assert evt["alert_level"] == 3  # additive L3 due to 78 >= 1.5*40
    assert evt["synthetic"] is True
    assert body["alert"]["state"] == "simulated_delivered"

    # Generate work order from persisted evidence
    wo = client.post("/api/work-orders", json={"segment_id": "seg-village-xing"})
    assert wo.status_code == 200
    wo_id = wo.json()["work_order"]["id"]
    assert wo.json()["work_order"]["status"] == "Draft"

    upd = client.patch(f"/api/work-orders/{wo_id}", json={"status": "Awaiting Authority Review"})
    assert upd.status_code == 200
    assert upd.json()["work_order"]["status"] == "Awaiting Authority Review"


def test_offline_outbox_queue_and_replay(client: TestClient) -> None:
    # Switch global connectivity offline
    off = client.patch("/api/connectivity", json={"mode": "offline"})
    assert off.status_code == 200
    assert off.json()["mode"] == "offline"

    sim = client.post(
        "/api/simulations/run",
        json={
            "segment_id": "seg-canal-crossing",
            "speed_kmh": 70.0,
            "speed_limit_kmh": 40.0,
            "geometry_type": "village_crossing",
            "visibility_pct": 30.0,
            "pedestrian_present": True,
            "animal_present": False,
            "near_miss_count": 2,
            "driver_response": "ignores",
            "connectivity_state": "offline",
        },
    )
    assert sim.status_code == 200
    assert sim.json()["event"]["level_2_active"] is True
    assert sim.json()["event"]["alert_level"] == 3
    assert sim.json()["outbox_message"]["state"] == "pending"

    # Reconnect and verify replay receipt
    on = client.patch("/api/connectivity", json={"mode": "online"})
    assert on.status_code == 200
    assert on.json()["replayed_count"] >= 1
    assert on.json()["pending_outbox_count"] == 0


def test_sensor_fault_does_not_invent_speed(client: TestClient) -> None:
    sim = client.post(
        "/api/simulations/run",
        json={
            "segment_id": "seg-north-bridge",
            "speed_kmh": 65.0,
            "speed_limit_kmh": 30.0,
            "geometry_type": "blind_curve",
            "visibility_pct": 40.0,
            "sensor_fault": True,
        },
    )
    assert sim.status_code == 200
    evt = sim.json()["event"]
    assert evt["sensor_fault"] is True
    assert evt["speed_kmh"] is None
    assert evt["risk_score"] is None
    assert evt["board_message"] == "CAUTION — SENSOR CHECK"


def test_validation_error_and_csv_exports_and_reset(client: TestClient) -> None:
    bad = client.post(
        "/api/simulations/run",
        json={
            "segment_id": "seg-village-xing",
            "speed_kmh": -5.0,
            "speed_limit_kmh": 40.0,
            "geometry_type": "village_crossing",
            "visibility_pct": 20.0,
        },
    )
    assert bad.status_code == 422

    unknown = client.get("/api/segments/does-not-exist")
    assert unknown.status_code == 404

    ev_csv = client.get("/api/events/export.csv")
    assert ev_csv.status_code == 200
    assert "SYNTHETIC DEMO DATA" in ev_csv.text

    evd_csv = client.get("/api/evidence/export.csv")
    assert evd_csv.status_code == 200
    assert "SYNTHETIC / DEMO DATA" in evd_csv.text

    reset = client.post("/api/simulations/reset")
    assert reset.status_code == 200
    assert reset.json()["status"] == "reset_complete"
