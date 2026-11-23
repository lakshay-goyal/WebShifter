"""Local privacy operations; upstream erasure stays the platform owner's responsibility."""

from __future__ import annotations

import hashlib
import json
import shutil
from datetime import datetime, timedelta
from pathlib import Path

from .domain import Snapshot
from .storage import SQLiteRepository


class PrivacyService:
    def __init__(self, repository: SQLiteRepository, data_dir: Path):
        self.repository, self.data_dir = repository, data_dir

    def erase_tenant(self, tenant_id: str, now: datetime) -> dict[str, int]:
        with self.repository.connection() as db:
            db.execute("BEGIN IMMEDIATE")
            result = db.execute("DELETE FROM records WHERE tenant=?", (tenant_id,))
            db.execute("DELETE FROM outbox WHERE tenant=?", (tenant_id,))
            db.execute("DELETE FROM jobs WHERE tenant=? AND id!='worker-lease'", (tenant_id,))
            db.execute(
                "INSERT INTO records VALUES(?,'tenant_erased','active',?,?)",
                (tenant_id, json.dumps({"at": now.isoformat()}), now.isoformat()),
            )
        for root in ("reports", "previews"):
            directory = self.data_dir / root / tenant_id
            if directory.exists():
                shutil.rmtree(directory)
        return {"removed_records": result.rowcount, "upstream_deletion_required": 1}

    def erase_customer(self, tenant_id: str, customer_id: str, now: datetime) -> dict[str, int]:
        # Keep only a tenant-salted identifier hash to prevent old exports resurrecting data.
        erased_key = hashlib.sha256(f"{tenant_id}:{customer_id}".encode()).hexdigest()
        self.repository.put(tenant_id, "erased_customer", erased_key, {"at": now.isoformat()})
        snapshot_data = self.repository.get(tenant_id, "snapshot", "latest")
        snapshot = Snapshot.model_validate(snapshot_data) if snapshot_data else None
        with self.repository.connection() as db:
            rows = db.execute(
                "SELECT kind,id,data FROM records WHERE tenant=?", (tenant_id,)
            ).fetchall()
            removed = 0
            for row in rows:
                kind, data = row["kind"], json.loads(row["data"])
                matches = data.get("customer_id") == customer_id or customer_id in data.get(
                    "customer_ids", []
                )
                if kind in {
                    "report",
                    "report_receipt",
                    "proposal",
                    "experiment",
                    "experiment_result",
                }:
                    matches = True  # Derived audiences may contain IDs deeply nested in aggregates.
                if kind == "audit":
                    matches = (
                        True  # Operator labels can contain personal data; drop old local audit.
                    )
                if kind == "suppression" and row["id"] == customer_id:
                    matches = True
                if matches:
                    db.execute(
                        "DELETE FROM records WHERE tenant=? AND kind=? AND id=?",
                        (tenant_id, kind, row["id"]),
                    )
                    if kind == "draft":
                        db.execute(
                            "DELETE FROM records WHERE tenant=? AND kind='approval' AND id=?",
                            (tenant_id, row["id"]),
                        )
                        db.execute(
                            "UPDATE outbox SET status='skipped',error='Audience erased' "
                            "WHERE tenant=? AND draft_id=? AND status='pending'",
                            (tenant_id, row["id"]),
                        )
                    removed += 1
            db.execute(
                "DELETE FROM outbox WHERE tenant=? AND customer_id=?", (tenant_id, customer_id)
            )
            db.execute("DELETE FROM jobs WHERE tenant=? AND id!='worker-lease'", (tenant_id,))
        if snapshot:
            self.repository.save_snapshot(snapshot)
        for directory in (
            self.data_dir / "reports" / tenant_id,
            self.data_dir / "previews" / tenant_id,
        ):
            if directory.exists():
                shutil.rmtree(directory)
        # Suppress tombstoned records forever unless the operator reconciles a new source identity.
        self.repository.audit(tenant_id, "privacy.erased", {"customer_hash": erased_key})
        return {"removed_records": removed, "upstream_deletion_required": 1}

    def retain(self, tenant_id: str, now: datetime, days: int = 180) -> dict[str, int]:
        if days < 7:
            raise ValueError("retention must be at least seven days")
        cutoff = now - timedelta(days=days)
        previous = self.repository.get(tenant_id, "retention_policy", "active")
        if previous:
            cutoff = max(cutoff, datetime.fromisoformat(previous["cutoff"]))
        self.repository.put(tenant_id, "retention_policy", "active", {"cutoff": cutoff.isoformat()})
        counts = {"removed_records": 0}
        with self.repository.connection() as db:
            rows = db.execute(
                "SELECT kind,id,data,updated_at FROM records WHERE tenant=?", (tenant_id,)
            ).fetchall()
            for row in rows:
                if row["kind"] not in {
                    "event",
                    "message",
                    "report",
                    "audit",
                    "unmatched_event",
                    "report_receipt",
                    "draft",
                    "proposal",
                    "experiment",
                    "experiment_result",
                    "ai_call",
                    "sent_content",
                }:
                    continue
                data = json.loads(row["data"])
                timestamp = data.get(
                    "occurred_at", data.get("sent_at", data.get("expires_at", row["updated_at"]))
                )
                if datetime.fromisoformat(timestamp) < cutoff:
                    db.execute(
                        "DELETE FROM records WHERE tenant=? AND kind=? AND id=?",
                        (tenant_id, row["kind"], row["id"]),
                    )
                    counts["removed_records"] += 1
                    if row["kind"] == "draft":
                        db.execute(
                            "DELETE FROM records WHERE tenant=? AND kind='approval' AND id=?",
                            (tenant_id, row["id"]),
                        )
                        db.execute(
                            "UPDATE outbox SET status='skipped',error='Campaign retention expired' "
                            "WHERE tenant=? AND draft_id=? AND status='pending'",
                            (tenant_id, row["id"]),
                        )
                    if row["kind"] == "report":
                        directory = self.data_dir / "reports" / tenant_id / row["id"]
                        if directory.exists():
                            shutil.rmtree(directory)
            db.execute(
                "DELETE FROM outbox WHERE tenant=? AND updated_at<? AND status!='pending'",
                (tenant_id, cutoff.isoformat()),
            )
        data = self.repository.get(tenant_id, "snapshot", "latest")
        if data:
            snapshot = Snapshot.model_validate(data)
            snapshot.orders = [item for item in snapshot.orders if item.occurred_at >= cutoff]
            snapshot.messages = [item for item in snapshot.messages if item.sent_at >= cutoff]
            snapshot.events = [item for item in snapshot.events if item.occurred_at >= cutoff]
            self.repository.save_snapshot(snapshot)
        previews = self.data_dir / "previews" / tenant_id
        if previews.exists():
            for item in previews.iterdir():
                if item.is_file() and item.stat().st_mtime < cutoff.timestamp():
                    item.unlink()
        return counts
