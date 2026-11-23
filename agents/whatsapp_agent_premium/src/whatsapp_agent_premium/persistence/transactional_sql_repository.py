"""Transactional sql repository."""

from __future__ import annotations

import hashlib
import json
from contextlib import contextmanager
from datetime import datetime, timedelta
from decimal import Decimal
from threading import RLock, local

from whatsapp_agent_premium.data_models.application_exceptions import (
    OperationConflictError,
    TenantRecordNotFoundError,
)
from whatsapp_agent_premium.data_models.time_windows import get_current_utc_time


class TransactionalSqlTenantRepository:
    """Common behavior over a tiny transactional SQL adapter."""

    def __init__(self):
        self._local = local()
        self._lock = RLock()

    @contextmanager
    def tenant_transaction(self, tenant_id: str):
        """Group storage changes atomically and reject nested access to a different tenant."""
        with self._lock:
            existing = getattr(self._local, "connection", None)
            if existing is not None:
                if self._local.tenant_id != tenant_id:
                    raise OperationConflictError("Cross-tenant nested transaction rejected")
                yield
                return
            connection = self._open_database_connection()
            self._local.connection = connection
            self._local.tenant_id = tenant_id
            try:
                self._begin_tenant_transaction(connection, tenant_id)
                yield
                connection.commit()
            except BaseException:
                connection.rollback()
                raise
            finally:
                self._local.connection = None
                connection.close()

    def _execute_sql_statement(self, statement: str, values=()):
        return self._local.connection.execute(self._convert_sql_placeholders(statement), values)

    def save_tenant_record(self, tenant_id: str, kind: str, key: str, payload: dict) -> None:
        """Insert or replace one record within the specified tenant and record kind."""
        with self.tenant_transaction(tenant_id):
            self._execute_sql_statement(
                "INSERT INTO records(tenant_id,kind,id,payload,updated_at) VALUES(?,?,?,?,?) "
                "ON CONFLICT(tenant_id,kind,id) DO UPDATE SET "
                "payload=excluded.payload,updated_at=excluded.updated_at",
                (
                    tenant_id,
                    kind,
                    key,
                    json.dumps(payload, default=str),
                    get_current_utc_time().isoformat(),
                ),
            )

    def get_required_tenant_record(self, tenant_id: str, kind: str, key: str) -> dict:
        """Return a tenant-scoped record or raise TenantRecordNotFoundError."""
        with self.tenant_transaction(tenant_id):
            row = self._execute_sql_statement(
                "SELECT payload FROM records WHERE tenant_id=? AND kind=? AND id=?",
                (tenant_id, kind, key),
            ).fetchone()
            if row is None:
                raise TenantRecordNotFoundError(f"{kind} record not found")
            return json.loads(row[0])

    def get_optional_tenant_record(self, tenant_id: str, kind: str, key: str) -> dict | None:
        """Return a tenant-scoped record, or None when no matching record exists."""
        try:
            return self.get_required_tenant_record(tenant_id, kind, key)
        except TenantRecordNotFoundError:
            return None

    def list_tenant_records(self, tenant_id: str, kind: str) -> list[dict]:
        """Return all saved records of this kind belonging to the specified tenant."""
        with self.tenant_transaction(tenant_id):
            rows = self._execute_sql_statement(
                "SELECT payload FROM records WHERE tenant_id=? AND kind=? ORDER BY id",
                (tenant_id, kind),
            ).fetchall()
            return [json.loads(row[0]) for row in rows]

    def list_tenant_record_keys(self, tenant_id: str, kind: str) -> list[str]:
        """Return the saved identifiers for one tenant and record kind."""
        with self.tenant_transaction(tenant_id):
            return [
                r[0]
                for r in self._execute_sql_statement(
                    "SELECT id FROM records WHERE tenant_id=? AND kind=?", (tenant_id, kind)
                ).fetchall()
            ]

    def delete_tenant_record(self, tenant_id: str, kind: str, key: str) -> None:
        """Delete only the identified tenant-scoped record inside a transaction."""
        with self.tenant_transaction(tenant_id):
            self._execute_sql_statement(
                "DELETE FROM records WHERE tenant_id=? AND kind=? AND id=?", (tenant_id, kind, key)
            )

    def claim_scheduled_job(self, tenant_id: str, key: str) -> bool:
        # Running jobs require an explicit operator recovery after a crash. This
        # avoids an expired lease causing two LLM jobs to run concurrently.
        """Claim a new or explicitly failed job; refuse concurrent or completed duplicates."""
        with self.tenant_transaction(tenant_id):
            previous = self.get_optional_tenant_record(tenant_id, "job", key)
            if previous and previous["status"] != "failed":
                return False
            self.save_tenant_record(
                tenant_id,
                "job",
                key,
                {"id": key, "status": "running", "started_at": get_current_utc_time().isoformat()},
            )
            return True

    def record_scheduled_job_outcome(self, tenant_id: str, key: str, status: str) -> None:
        """Persist the outcome of an already claimed scheduled job."""
        with self.tenant_transaction(tenant_id):
            job = self.get_required_tenant_record(tenant_id, "job", key)
            self.save_tenant_record(
                tenant_id,
                "job",
                key,
                {**job, "status": status, "finished_at": get_current_utc_time().isoformat()},
            )

    def get_message_frequency_and_reserved_spend(
        self, tenant_id, contact_id, now
    ) -> tuple[int, int, Decimal]:
        """Return weekly contact count, daily tenant count and this month's reserved cost."""
        reservations = self.list_tenant_records(tenant_id, "reservation")
        weekly = daily = 0
        spent = Decimal(0)
        for item in reservations:
            if item.get("released"):
                continue
            at = datetime.fromisoformat(item["at"])
            contact_hash = hashlib.sha256(f"{tenant_id}:{contact_id}".encode()).hexdigest()
            if now - timedelta(days=7) <= at <= now and item["contact_hash"] == contact_hash:
                weekly += 1
            if at.date() == now.date():
                daily += 1
            if (at.year, at.month) == (now.year, now.month):
                spent += Decimal(item["cost"])
        return weekly, daily, spent

    def reserve_message_budget_and_frequency(
        self, tenant_id, key, contact_id, now, cost, budget, weekly_cap, daily_cap
    ) -> bool:
        """Atomically reserve a unique submission against spend and frequency caps."""
        with self.tenant_transaction(tenant_id):
            if self.get_optional_tenant_record(tenant_id, "reservation", key):
                return False
            weekly, daily, spent = self.get_message_frequency_and_reserved_spend(
                tenant_id, contact_id, now
            )
            if weekly >= weekly_cap or daily >= daily_cap or spent + cost > budget:
                raise OperationConflictError("Atomic send budget or frequency limit reached")
            self.save_tenant_record(
                tenant_id,
                "reservation",
                key,
                {
                    "id": key,
                    "contact_hash": hashlib.sha256(
                        f"{tenant_id}:{contact_id}".encode()
                    ).hexdigest(),
                    "at": now.isoformat(),
                    "cost": str(cost),
                    "released": False,
                },
            )
            return True

    def reserve_monthly_ai_request(self, tenant_id, now, allowance) -> bool:
        """Reserve one model request only when this client's monthly allowance remains."""
        key = now.strftime("%Y-%m")
        with self.tenant_transaction(tenant_id):
            usage = self.get_optional_tenant_record(tenant_id, "ai_usage", key) or {
                "id": key,
                "calls": 0,
            }
            if usage["calls"] >= allowance:
                return False
            usage["calls"] += 1
            self.save_tenant_record(tenant_id, "ai_usage", key, usage)
            return True
