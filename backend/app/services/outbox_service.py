"""Store-and-forward simulated offline outbox service."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import Alert, OutboxMessage


def _new_id(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:10].upper()}"


def enqueue_level3_message(
    db: Session,
    *,
    alert: Alert,
    node_id: str,
    payload: dict[str, object],
    created_at: datetime,
) -> OutboxMessage:
    """Queue a Level 3 escalation message while simulated node-cloud connectivity is offline."""
    msg = OutboxMessage(
        id=_new_id("OBX"),
        alert_id=alert.id,
        node_id=node_id,
        message_type="level3_escalation_simulated",
        payload_json=payload,
        state="pending",
        created_at=created_at,
        replayed_at=None,
        receipt_code=None,
        synthetic=True,
    )
    db.add(msg)
    return msg


def replay_pending_outbox(db: Session, node_id: str | None = None) -> list[OutboxMessage]:
    """Simulate delivery of all queued outbox messages and record synthetic receipts."""
    stmt = select(OutboxMessage).where(OutboxMessage.state == "pending")
    if node_id:
        stmt = stmt.where(OutboxMessage.node_id == node_id)
    pending = list(db.scalars(stmt.order_by(OutboxMessage.created_at.asc())))
    now = datetime.now(timezone.utc)
    for msg in pending:
        receipt = f"SIM-RCPT-{uuid.uuid4().hex[:8].upper()}"
        msg.state = "simulated_delivered"
        msg.replayed_at = now
        msg.receipt_code = receipt
        if msg.alert_id:
            alert = db.get(Alert, msg.alert_id)
            if alert:
                alert.state = "simulated_delivered"
                alert.delivered_at = now
                alert.delivery_receipt = receipt
    db.flush()
    return pending
