from __future__ import annotations

import hashlib
from datetime import UTC, datetime, timedelta

import pytest

from email_agent_premium.delivery import DeliveryRejected, DeliveryUncertain
from email_agent_premium.domain import (
    Analysis,
    Finding,
    InsightBundle,
    Period,
    Segment,
    TenantConfig,
)
from email_agent_premium.reporting_delivery import ReportEmailService
from email_agent_premium.storage import SQLiteRepository

NOW = datetime(2026, 11, 22, 12, tzinfo=UTC)


class CapturingProvider:
    def __init__(self, *, dry_run=True, error=None):
        self.is_dry_run = dry_run
        self.error = error
        self.calls = []

    def send(self, envelope, idempotency_key):
        self.calls.append((envelope, idempotency_key))
        if self.error:
            raise self.error
        return "dry-run:preview" if self.is_dry_run else "provider-accepted"


@pytest.fixture
def config():
    return TenantConfig(
        id="shop",
        name="Shop <script>",
        sources=[],
        sender="Service <reports@example.com>",
        report_recipients=["owner@example.com"],
    )


@pytest.fixture
def repository(tmp_path):
    return SQLiteRepository(tmp_path / "reports.sqlite3")


def store_report(repository, tenant="shop", report_id="weekly", model="offline"):
    analysis = Analysis(
        tenant_id=tenant,
        period=Period(start=NOW - timedelta(days=7), end=NOW),
        metrics={"sent": 10, "net_revenue": "100.50", "sender_authentication_status": None},
        campaigns={"private-campaign-id": {"sent": 10}},
        segments=[
            Segment(
                name="at_risk_customers",
                customer_ids=["private-customer-id"],
                description="Private private@example.com is an at risk customer",
            )
        ],
        findings=[
            Finding(
                code="source_warning",
                severity="warning",
                detail="private-customer-id private@example.com source payload",
            )
        ],
        recommendations={"private-customer-id": ["private-product-id"]},
    )
    insights = InsightBundle(
        summary="private@example.com private-customer-id",
        model=model,
        next_actions=["Check private@example.com and private-customer-id"],
    )
    repository.put(
        tenant,
        "report",
        report_id,
        {
            "analysis": analysis.model_dump(mode="json"),
            "insights": insights.model_dump(mode="json"),
            "artifacts": {"markdown": "private-path"},
        },
    )


def test_report_email_contains_aggregates_without_audiences_or_raw_warning_prose(
    config, repository
):
    store_report(repository)
    provider = CapturingProvider()
    result = ReportEmailService(config, repository, provider).send("weekly", NOW)
    assert result["counts"] == {"dry_run": 1}
    envelope, key = provider.calls[0]
    assert envelope.recipient == "owner@example.com"
    assert "private@example.com" not in envelope.text
    assert "private-customer-id" not in envelope.text
    assert "private-campaign-id" not in envelope.text
    assert "private-product-id" not in envelope.text
    assert "private-path" not in envelope.text
    assert "No OpenAI interpretation" in envelope.text
    assert "at_risk_customers: 1 customers" in envelope.text
    assert "<script>" not in envelope.html
    assert envelope.headers == {}  # Operational service report, not a marketing blast.
    assert key.startswith("report-") and len(key) < 256


def test_live_reports_require_explicit_tenant_configuration(config, repository):
    store_report(repository)
    provider = CapturingProvider(dry_run=False)
    with pytest.raises(ValueError, match="live_sending"):
        ReportEmailService(config, repository, provider).send("weekly", NOW)
    assert not provider.calls
    config.live_sending = True
    assert ReportEmailService(config, repository, provider).send("weekly", NOW)["counts"] == {
        "accepted": 1
    }


def test_repeat_calls_do_not_send_accepted_report_again(config, repository):
    store_report(repository)
    provider = CapturingProvider()
    service = ReportEmailService(config, repository, provider)
    service.send("weekly", NOW)
    result = service.send("weekly", NOW + timedelta(days=3))
    assert result["counts"] == {"dry_run": 1}
    assert len(provider.calls) == 1


@pytest.mark.parametrize(
    "error,status",
    [
        (DeliveryUncertain("possibly accepted"), "uncertain"),
        (DeliveryRejected("rejected"), "rejected"),
        (RuntimeError("private provider failure"), "uncertain"),
    ],
)
def test_provider_errors_are_durable_terminal_states(config, repository, error, status):
    store_report(repository)
    provider = CapturingProvider(error=error)
    service = ReportEmailService(config, repository, provider)
    assert service.send("weekly", NOW)["counts"] == {status: 1}
    assert service.send("weekly", NOW + timedelta(days=3))["counts"] == {status: 1}
    assert len(provider.calls) == 1
    receipts = repository.list(config.id, "report_receipt")
    assert receipts[0]["status"] == status
    assert "private provider" not in str(receipts)


def test_process_crash_during_submission_is_held_after_lease_expires(config, repository):
    store_report(repository)
    provider = CapturingProvider(error=KeyboardInterrupt())
    service = ReportEmailService(config, repository, provider)
    with pytest.raises(KeyboardInterrupt):
        service.send("weekly", NOW)
    assert repository.list(config.id, "report_receipt")[0]["status"] == "submitting"
    provider.error = None
    result = service.send("weekly", NOW + timedelta(hours=2))
    assert result["counts"] == {"uncertain": 1}
    assert len(provider.calls) == 1


def test_job_lease_blocks_a_concurrent_sender(config, repository):
    store_report(repository)
    digest = hashlib.sha256(config.report_recipients[0].encode()).hexdigest()
    assert repository.claim_job(config.id, f"report-email:weekly:{digest}", NOW)
    provider = CapturingProvider()
    assert ReportEmailService(config, repository, provider).send("weekly", NOW)["counts"] == {
        "already_claimed": 1
    }
    assert not provider.calls


def test_recipients_come_only_from_tenant_config_and_are_deduplicated(config, repository):
    store_report(repository)
    config.report_recipients = ["Owner <owner@example.com>", "OWNER@example.com"]
    provider = CapturingProvider()
    result = ReportEmailService(config, repository, provider).send("weekly", NOW)
    assert result["counts"] == {"dry_run": 1}
    assert len(provider.calls) == 1
    config.report_recipients = []
    assert (
        ReportEmailService(config, repository, provider).send("weekly", NOW)["status"]
        == "no_recipients"
    )


def test_report_tenant_mismatch_and_unknown_report_never_send(config, repository):
    provider = CapturingProvider()
    service = ReportEmailService(config, repository, provider)
    with pytest.raises(ValueError, match="unknown report"):
        service.send("missing", NOW)
    store_report(repository, tenant="other")
    repository.put("shop", "report", "mismatched", repository.get("other", "report", "weekly"))
    with pytest.raises(ValueError, match="tenant mismatch"):
        service.send("mismatched", NOW)
    assert not provider.calls


def test_model_report_prose_redacts_known_customer_ids_and_addresses(config, repository):
    store_report(repository, model="configured-openai-model")
    provider = CapturingProvider()
    ReportEmailService(config, repository, provider).send("weekly", NOW)
    text = provider.calls[0][0].text
    assert "private@example.com" not in text
    assert "private-customer-id" not in text
    assert "[contact omitted]" in text and "[customer omitted]" in text
