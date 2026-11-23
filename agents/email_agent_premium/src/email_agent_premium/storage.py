"""Durable tenant-scoped state and atomic job/outbox claims on a local disk."""

from __future__ import annotations

import json
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

from .domain import CampaignDraft, Event, Message, Snapshot


class SQLiteRepository:
    def __init__(self, path: Path | str):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.connection() as db:
            db.executescript("""
                PRAGMA journal_mode=WAL;
                CREATE TABLE IF NOT EXISTS records (
                  tenant TEXT NOT NULL, kind TEXT NOT NULL, id TEXT NOT NULL,
                  data TEXT NOT NULL, updated_at TEXT NOT NULL,
                  PRIMARY KEY(tenant,kind,id));
                CREATE TABLE IF NOT EXISTS jobs (
                  tenant TEXT NOT NULL, id TEXT NOT NULL, status TEXT NOT NULL,
                  started_at TEXT NOT NULL, result TEXT, error TEXT,
                  PRIMARY KEY(tenant,id));
                CREATE TABLE IF NOT EXISTS outbox (
                  tenant TEXT NOT NULL, id TEXT NOT NULL, draft_id TEXT NOT NULL,
                  customer_id TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
                  attempts INTEGER NOT NULL DEFAULT 0, due_at TEXT NOT NULL,
                  provider_id TEXT, error TEXT, updated_at TEXT NOT NULL,
                  PRIMARY KEY(tenant,id), UNIQUE(tenant,draft_id,customer_id));
                CREATE UNIQUE INDEX IF NOT EXISTS provider_identity
                  ON outbox(tenant,provider_id) WHERE provider_id IS NOT NULL;
            """)

    @contextmanager
    def connection(self) -> Iterator[sqlite3.Connection]:
        db = sqlite3.connect(self.path, timeout=30)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA busy_timeout=30000")
        try:
            with db:
                yield db
        finally:
            db.close()

    def put(self, tenant: str, kind: str, identifier: str, data: dict[str, Any]) -> None:
        with self.connection() as db:
            db.execute("BEGIN IMMEDIATE")
            if (
                kind != "tenant_erased"
                and db.execute(
                    "SELECT 1 FROM records WHERE tenant=? AND kind='tenant_erased' AND id='active'",
                    (tenant,),
                ).fetchone()
            ):
                raise ValueError("tenant has been erased")
            db.execute(
                "INSERT INTO records VALUES(?,?,?,?,?) ON CONFLICT(tenant,kind,id) "
                "DO UPDATE SET data=excluded.data,updated_at=excluded.updated_at",
                (tenant, kind, identifier, json.dumps(data), datetime.now(UTC).isoformat()),
            )

    def get(self, tenant: str, kind: str, identifier: str) -> dict[str, Any] | None:
        with self.connection() as db:
            row = db.execute(
                "SELECT data FROM records WHERE tenant=? AND kind=? AND id=?",
                (tenant, kind, identifier),
            ).fetchone()
        return json.loads(row["data"]) if row else None

    def list(self, tenant: str, kind: str) -> list[dict[str, Any]]:
        with self.connection() as db:
            rows = db.execute(
                "SELECT data FROM records WHERE tenant=? AND kind=? ORDER BY id", (tenant, kind)
            ).fetchall()
        return [json.loads(row["data"]) for row in rows]

    def audit(self, tenant: str, action: str, detail: dict[str, Any]) -> None:
        from uuid import uuid4

        self.put(
            tenant,
            "audit",
            str(uuid4()),
            {"action": action, "detail": detail, "at": datetime.now(UTC).isoformat()},
        )

    def list_items(self, tenant: str, kind: str) -> list[tuple[str, dict[str, Any]]]:
        with self.connection() as db:
            rows = db.execute(
                "SELECT id,data FROM records WHERE tenant=? AND kind=? ORDER BY id", (tenant, kind)
            ).fetchall()
        return [(row["id"], json.loads(row["data"])) for row in rows]

    def reserve_ai_call(self, tenant: str, month: str, limit: int, now: datetime) -> None:
        with self.connection() as db:
            db.execute("BEGIN IMMEDIATE")
            if db.execute(
                "SELECT 1 FROM records WHERE tenant=? AND kind='tenant_erased' AND id='active'",
                (tenant,),
            ).fetchone():
                raise ValueError("tenant has been erased")
            row = db.execute(
                "SELECT data FROM records WHERE tenant=? AND kind='ai_budget' AND id=?",
                (tenant, month),
            ).fetchone()
            data = json.loads(row["data"]) if row else {"calls": 0, "month": month}
            if data["calls"] >= limit:
                raise ValueError("tenant monthly AI call allowance exhausted")
            data["calls"] += 1
            db.execute(
                "INSERT INTO records VALUES(?,'ai_budget',?,?,?) "
                "ON CONFLICT(tenant,kind,id) DO UPDATE SET data=excluded.data,"
                "updated_at=excluded.updated_at",
                (tenant, month, json.dumps(data), now.isoformat()),
            )

    def save_snapshot(self, snapshot: Snapshot) -> Snapshot:
        snapshot = self.redact_snapshot(snapshot)
        self.put(snapshot.tenant_id, "snapshot", "latest", snapshot.model_dump(mode="json"))
        for event in snapshot.events:
            self.record_event(snapshot.tenant_id, event)
        return snapshot

    def erased(self, tenant: str, customer_id: str) -> bool:
        import hashlib

        key = hashlib.sha256(f"{tenant}:{customer_id}".encode()).hexdigest()
        return self.get(tenant, "erased_customer", key) is not None

    def redact_snapshot(self, snapshot: Snapshot) -> Snapshot:
        retention = self.get(snapshot.tenant_id, "retention_policy", "active")
        cutoff = datetime.fromisoformat(retention["cutoff"]) if retention else None
        blocked = {
            customer.id
            for customer in snapshot.customers
            if self.erased(snapshot.tenant_id, customer.id)
        }
        return snapshot.model_copy(
            update={
                "customers": [item for item in snapshot.customers if item.id not in blocked],
                "orders": [
                    item
                    for item in snapshot.orders
                    if item.customer_id not in blocked
                    and not self.erased(snapshot.tenant_id, item.customer_id)
                    and (cutoff is None or item.occurred_at >= cutoff)
                ],
                "messages": [
                    item
                    for item in snapshot.messages
                    if item.customer_id not in blocked
                    and not self.erased(snapshot.tenant_id, item.customer_id)
                    and (cutoff is None or item.sent_at >= cutoff)
                ],
                "events": [
                    item
                    for item in snapshot.events
                    if (
                        not item.customer_id
                        or (
                            item.customer_id not in blocked
                            and not self.erased(snapshot.tenant_id, item.customer_id)
                        )
                    )
                    and (cutoff is None or item.occurred_at >= cutoff)
                ],
            }
        )

    def record_event(self, tenant: str, event: Event) -> bool:
        if self.get(tenant, "tenant_erased", "active"):
            return False
        if event.customer_id and self.erased(tenant, event.customer_id):
            return False
        if event.customer_id and event.kind in {"unsubscribed", "complained", "bounced"}:
            self.suppress(tenant, event.customer_id, event.kind)
        retention = self.get(tenant, "retention_policy", "active")
        if retention and event.occurred_at < datetime.fromisoformat(retention["cutoff"]):
            return False
        with self.connection() as db:
            db.execute("BEGIN IMMEDIATE")
            if db.execute(
                "SELECT 1 FROM records WHERE tenant=? AND kind='tenant_erased' AND id='active'",
                (tenant,),
            ).fetchone():
                return False
            result = db.execute(
                "INSERT OR IGNORE INTO records VALUES(?,?,?,?,?)",
                (tenant, "event", event.id, event.model_dump_json(), datetime.now(UTC).isoformat()),
            )
        if event.customer_id and event.kind in {"unsubscribed", "complained", "bounced"}:
            self.suppress(tenant, event.customer_id, event.kind)
        return result.rowcount == 1

    def suppress(self, tenant: str, customer_id: str, reason: str) -> None:
        self.put(tenant, "suppression", customer_id, {"reason": reason})

    def enrich_snapshot(self, snapshot: Snapshot) -> Snapshot:
        # Durable verified webhooks supplement dashboard exports, including late events.
        events = {event.id: event for event in snapshot.events}
        events.update(
            {
                item["id"]: Event.model_validate(item)
                for item in self.list(snapshot.tenant_id, "event")
            }
        )
        messages = {message.id: message for message in snapshot.messages}
        messages.update(
            {
                item["id"]: Message.model_validate(item)
                for item in self.list(snapshot.tenant_id, "message")
            }
        )
        customers = [
            customer.model_copy(update={"suppressed": True})
            if self.get(snapshot.tenant_id, "suppression", customer.id)
            else customer
            for customer in snapshot.customers
        ]
        return snapshot.model_copy(
            update={
                "events": list(events.values()),
                "messages": list(messages.values()),
                "customers": customers,
            }
        )

    def claim_job(self, tenant: str, identifier: str, now: datetime) -> bool:
        with self.connection() as db:
            db.execute("BEGIN IMMEDIATE")
            if db.execute(
                "SELECT 1 FROM records WHERE tenant=? AND kind='tenant_erased' AND id='active'",
                (tenant,),
            ).fetchone():
                return False
            row = db.execute(
                "SELECT * FROM jobs WHERE tenant=? AND id=?", (tenant, identifier)
            ).fetchone()
            if row and (
                row["status"] == "completed"
                or (
                    row["status"] == "running"
                    and datetime.fromisoformat(row["started_at"]) > now - timedelta(hours=1)
                )
            ):
                return False
            db.execute(
                "INSERT INTO jobs VALUES(?,?, 'running',?,NULL,NULL) "
                "ON CONFLICT(tenant,id) DO UPDATE SET status='running', "
                "started_at=excluded.started_at,error=NULL",
                (tenant, identifier, now.isoformat()),
            )
        return True

    def finish_job(self, tenant: str, identifier: str, result: dict[str, Any]) -> None:
        with self.connection() as db:
            db.execute(
                "UPDATE jobs SET status='completed',result=? WHERE tenant=? AND id=?",
                (json.dumps(result), tenant, identifier),
            )

    def fail_job(self, tenant: str, identifier: str, error: str) -> None:
        with self.connection() as db:
            db.execute(
                "UPDATE jobs SET status='failed',error=? WHERE tenant=? AND id=?",
                (error, tenant, identifier),
            )

    def enqueue(self, draft: CampaignDraft, now: datetime) -> int:
        count = 0
        with self.connection() as db:
            db.execute("BEGIN IMMEDIATE")
            if db.execute(
                "SELECT 1 FROM records WHERE tenant=? AND kind='tenant_erased' AND id='active'",
                (draft.tenant_id,),
            ).fetchone():
                return 0
            for customer_id in sorted(set(draft.customer_ids)):
                import hashlib

                identifier = hashlib.sha256(
                    f"{draft.tenant_id}:{draft.id}:{customer_id}".encode()
                ).hexdigest()
                result = db.execute(
                    "INSERT OR IGNORE INTO outbox "
                    "(tenant,id,draft_id,customer_id,due_at,updated_at) VALUES(?,?,?,?,?,?)",
                    (
                        draft.tenant_id,
                        identifier,
                        draft.id,
                        customer_id,
                        draft.scheduled_at.astimezone(UTC).isoformat(),
                        now.isoformat(),
                    ),
                )
                count += result.rowcount
        return count

    def claim_message(self, tenant: str, now: datetime) -> dict[str, Any] | None:
        with self.connection() as db:
            db.execute("BEGIN IMMEDIATE")
            if db.execute(
                "SELECT 1 FROM records WHERE tenant=? AND kind='tenant_erased' AND id='active'",
                (tenant,),
            ).fetchone():
                return None
            # A crashed submission can have reached the provider. Never blindly replay it.
            db.execute(
                "UPDATE outbox SET status='uncertain',error='Worker stopped during submission' "
                "WHERE tenant=? AND status='submitting' AND updated_at<?",
                (tenant, (now - timedelta(minutes=30)).isoformat()),
            )
            row = db.execute(
                "SELECT * FROM outbox WHERE tenant=? AND status='pending' "
                "AND due_at<=? ORDER BY due_at,id LIMIT 1",
                (tenant, now.astimezone(UTC).isoformat()),
            ).fetchone()
            if not row:
                return None
            db.execute(
                "UPDATE outbox SET status='submitting',attempts=attempts+1,updated_at=? "
                "WHERE tenant=? AND id=?",
                (now.isoformat(), tenant, row["id"]),
            )
        return dict(row)

    def finish_message(
        self,
        tenant: str,
        identifier: str,
        status: str,
        now: datetime,
        *,
        provider_id: str | None = None,
        error: str | None = None,
        due_at: datetime | None = None,
    ) -> None:
        with self.connection() as db:
            db.execute(
                "UPDATE outbox SET status=?,provider_id=COALESCE(?,provider_id),error=?,"
                "updated_at=?,due_at=COALESCE(?,due_at) WHERE tenant=? AND id=?",
                (
                    status,
                    provider_id,
                    error,
                    now.isoformat(),
                    due_at.astimezone(UTC).isoformat() if due_at else None,
                    tenant,
                    identifier,
                ),
            )

    def outbox(self, tenant: str) -> list[dict[str, Any]]:
        with self.connection() as db:
            return [
                dict(row)
                for row in db.execute(
                    "SELECT * FROM outbox WHERE tenant=? ORDER BY updated_at DESC", (tenant,)
                )
            ]

    def correlate(self, tenant: str, provider_id: str) -> dict[str, Any] | None:
        with self.connection() as db:
            row = db.execute(
                "SELECT * FROM outbox WHERE tenant=? AND provider_id=?", (tenant, provider_id)
            ).fetchone()
        return dict(row) if row else None

    @contextmanager
    def lease(self, tenant: str, name: str, now: datetime) -> Iterator[bool]:
        import uuid

        owner = uuid.uuid4().hex
        with self.connection() as db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute(
                "SELECT * FROM jobs WHERE tenant=? AND id=?", (tenant, name)
            ).fetchone()
            acquired = (
                not row
                or row["status"] != "running"
                or (datetime.fromisoformat(row["started_at"]) < now - timedelta(hours=1))
            )
            if acquired:
                db.execute(
                    "INSERT INTO jobs VALUES(?,?,'running',?,?,NULL) "
                    "ON CONFLICT(tenant,id) DO UPDATE SET status='running',"
                    "started_at=excluded.started_at,result=excluded.result",
                    (tenant, name, now.isoformat(), owner),
                )
        try:
            yield acquired
        finally:
            if acquired:
                with self.connection() as db:
                    db.execute(
                        "UPDATE jobs SET status='idle' WHERE tenant=? AND id=? AND result=?",
                        (tenant, name, owner),
                    )

    def heartbeat(self, tenant: str, name: str, now: datetime) -> None:
        with self.connection() as db:
            db.execute(
                "UPDATE jobs SET started_at=? WHERE tenant=? AND id=? AND status='running'",
                (now.isoformat(), tenant, name),
            )
