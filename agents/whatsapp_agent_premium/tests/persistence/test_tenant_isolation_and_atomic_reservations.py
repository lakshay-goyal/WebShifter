from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from decimal import Decimal

import pytest

from whatsapp_agent_premium.data_models.application_exceptions import (
    OperationConflictError,
    TenantRecordNotFoundError,
)
from whatsapp_agent_premium.persistence.sqlite_tenant_repository import (
    SqliteTenantRecordRepository,
)


def test_tenant_scoping_and_durable_reopen(tmp_path):
    path = tmp_path / "db.sqlite3"
    repo = SqliteTenantRecordRepository(path)
    repo.save_tenant_record("a", "report", "same", {"value": 1})
    repo.save_tenant_record("b", "report", "same", {"value": 2})
    assert repo.get_required_tenant_record("a", "report", "same")["value"] == 1
    assert (
        SqliteTenantRecordRepository(path).get_required_tenant_record("b", "report", "same")[
            "value"
        ]
        == 2
    )
    with pytest.raises(TenantRecordNotFoundError):
        repo.get_required_tenant_record("c", "report", "same")


def test_atomic_idempotency_and_budget_reservation(tmp_path):
    repo = SqliteTenantRecordRepository(tmp_path / "db.sqlite3")
    now = datetime(2026, 11, 22, 6, tzinfo=UTC)

    def reserve(i):
        try:
            return repo.reserve_message_budget_and_frequency(
                "a", str(i), "contact", now, Decimal(1), Decimal(3), 100, 100
            )
        except OperationConflictError:
            return False

    with ThreadPoolExecutor(max_workers=8) as pool:
        assert sum(pool.map(reserve, range(20))) == 3
    assert repo.get_message_frequency_and_reserved_spend("a", "contact", now)[2] == Decimal(3)
    assert not reserve(0)


def test_job_dedup_and_failed_retry(tmp_path):
    repo = SqliteTenantRecordRepository(tmp_path / "db.sqlite3")
    assert repo.claim_scheduled_job("a", "weekly:2026-11-22")
    assert not repo.claim_scheduled_job("a", "weekly:2026-11-22")
    repo.record_scheduled_job_outcome("a", "weekly:2026-11-22", "failed")
    assert repo.claim_scheduled_job("a", "weekly:2026-11-22")
    repo.record_scheduled_job_outcome("a", "weekly:2026-11-22", "completed")
    assert not repo.claim_scheduled_job("a", "weekly:2026-11-22")


def test_atomic_transaction_rollback(tmp_path):
    repo = SqliteTenantRecordRepository(tmp_path / "db.sqlite3")
    with pytest.raises(RuntimeError), repo.tenant_transaction("a"):
        repo.save_tenant_record("a", "draft", "1", {"x": 1})
        raise RuntimeError("rollback")
    assert repo.list_tenant_records("a", "draft") == []
