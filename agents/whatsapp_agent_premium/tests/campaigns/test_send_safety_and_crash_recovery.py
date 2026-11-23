"""Integration checks at approval, durable reservation and provider boundaries."""

from contextlib import contextmanager
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest

from whatsapp_agent_premium.application.settings_models import ClientTenantSettings
from whatsapp_agent_premium.campaigns.campaign_approval_and_dispatch import (
    CampaignApprovalAndDispatchService,
)
from whatsapp_agent_premium.data_models.application_exceptions import OperationConflictError
from whatsapp_agent_premium.data_models.collected_client_data import CollectedClientData
from whatsapp_agent_premium.data_models.commerce_records import CustomerContact
from whatsapp_agent_premium.data_models.conversation_records import ConversationMessage
from whatsapp_agent_premium.data_models.marketing_campaign_records import (
    OutboundMarketingCampaign,
    WhatsAppMessageTemplate,
    WhatsAppSubmissionResult,
)
from whatsapp_agent_premium.observability.audit_logging_and_tracing import (
    AuditLoggingAndTracingService,
)
from whatsapp_agent_premium.persistence.sqlite_tenant_repository import (
    SqliteTenantRecordRepository,
)
from whatsapp_agent_premium.privacy.customer_data_protection import (
    CustomerDataCollectionAndPrivacyService,
    create_tenant_privacy_fingerprint,
)

NOW = datetime(2026, 11, 22, 6, tzinfo=UTC)


class TestSource:
    __test__ = False

    def collect_client_data(self, tenant_id, window):
        return CollectedClientData(
            tenant_id=tenant_id,
            collected_at=NOW,
            contacts=[
                CustomerContact(
                    id="c1",
                    phone="+919999999999",
                    country="IN",
                    marketing_consent="granted",
                    consent_at=NOW - timedelta(days=1),
                    consent_evidence="synthetic explicit WhatsApp opt-in",
                )
            ],
        )


class TestProvider:
    __test__ = False

    def __init__(self):
        self.calls = 0
        self.template_reads = 0
        self.before_template = None
        self.failure = None

    def verify_phone_number_belongs_to_waba(self):
        return {"connected": True}

    def get_current_template_approval(self, name, language):
        self.template_reads += 1
        if self.before_template:
            self.before_template()
        return WhatsAppMessageTemplate(
            name=name,
            language=language,
            category="MARKETING",
            status="APPROVED",
            body="Explore {{1}}",
            parameter_count=1,
            waba_id="waba",
        )

    def submit_whatsapp_message(self, request):
        self.calls += 1
        if self.failure:
            raise self.failure
        return WhatsAppSubmissionResult(status="submitted", provider_id="wamid.test")


def approved_campaign(tmp_path):
    tenant = ClientTenantSettings(
        id="demo",
        name="Demo",
        sources=[{"kind": "json"}],
        whatsapp={"waba_id": "waba", "phone_number_id": "123", "ownership_verified": True},
        policy={
            "allowed_countries": ["IN"],
            "monthly_budget": "10",
            "currency": "INR",
            "approved_rate_ceiling": "1",
            "live_sending": True,
        },
    )
    repository = SqliteTenantRecordRepository(tmp_path / "campaign-security.sqlite")
    snapshots = CustomerDataCollectionAndPrivacyService(TestSource(), repository)
    provider = TestProvider()
    service = CampaignApprovalAndDispatchService(
        tenant,
        repository,
        snapshots,
        provider,
        AuditLoggingAndTracingService(repository),
        clock=lambda: NOW,
    )
    campaign = OutboundMarketingCampaign(
        id="launch1",
        tenant_id="demo",
        objective="Approved product update",
        template_name="launch_v1",
        language="en_US",
        contact_ids=["c1"],
        parameters={"c1": ["Verified item"]},
        scheduled_at=NOW,
        expires_at=NOW + timedelta(days=1),
        max_cost_per_message=Decimal(1),
        currency="INR",
    )
    draft = service.create_campaign_draft(campaign, NOW)
    service.approve_reviewed_campaign(campaign.id, draft["digest"], "test reviewer", NOW)
    return tenant, repository, snapshots, provider, service, campaign


def test_handoff_committed_after_collection_blocks_send(tmp_path):
    _, repository, _, provider, service, _ = approved_campaign(tmp_path)

    def activate_human():
        repository.save_tenant_record(
            "demo",
            "contact_patch",
            create_tenant_privacy_fingerprint("demo", "c1"),
            {"id": create_tenant_privacy_fingerprint("demo", "c1"), "human_active": True},
        )

        # The provider read follows source collection, reproducing a completed
        # handoff that arrives while the worker is checking its template.

    provider.before_template = activate_human
    service.dispatch_due_approved_campaign_messages(NOW)
    assert provider.calls == 0


def test_cancel_committed_after_reservation_before_submission_blocks_send(tmp_path):
    _, repository, _, provider, service, campaign = approved_campaign(tmp_path)
    original = repository.tenant_transaction
    state = {"armed": True, "inside_hook": False}

    @contextmanager
    def with_after_commit(tenant_id):
        with original(tenant_id):
            yield
        if state["inside_hook"] or not state["armed"]:
            return
        if getattr(repository._local, "connection", None) is not None:
            return
        state["inside_hook"] = True
        try:
            queued = repository.list_tenant_records(tenant_id, "outbox")
            if any(item["status"] == "uncertain" for item in queued):
                state["armed"] = False
                service.cancel_campaign_and_pending_messages(campaign.id)
        finally:
            state["inside_hook"] = False

    repository.tenant_transaction = with_after_commit
    service.dispatch_due_approved_campaign_messages(NOW)
    assert provider.calls == 0


def test_unexpected_crash_after_reservation_never_replays_on_restart(tmp_path):
    tenant, repository, snapshots, provider, service, _ = approved_campaign(tmp_path)
    provider.failure = RuntimeError("Simulated crash at provider boundary")
    with pytest.raises(RuntimeError):
        service.dispatch_due_approved_campaign_messages(NOW)
    assert repository.list_tenant_records("demo", "outbox")[0]["status"] == "uncertain"
    assert len(repository.list_tenant_records("demo", "reservation")) == 1
    provider.failure = None
    restarted = CampaignApprovalAndDispatchService(
        tenant,
        repository,
        snapshots,
        provider,
        AuditLoggingAndTracingService(repository),
        clock=lambda: NOW,
    )
    assert restarted.dispatch_due_approved_campaign_messages(NOW) == []
    assert provider.calls == 1


def test_expiry_and_post_approval_parameter_changes_are_blocked(tmp_path):
    _, repository, _, provider, service, campaign = approved_campaign(tmp_path)
    item = repository.get_required_tenant_record("demo", "campaign", campaign.id)
    item["campaign"]["parameters"]["c1"] = ["Unreviewed replacement"]
    repository.save_tenant_record("demo", "campaign", campaign.id, item)
    service.dispatch_due_approved_campaign_messages(NOW)
    assert provider.calls == 0
    assert repository.list_tenant_records("demo", "outbox")[0]["reason"] == "Approval is stale"


def test_approved_campaign_rejects_duplicate_id_and_wrong_tenant_access(tmp_path):
    _, repository, _, _, service, campaign = approved_campaign(tmp_path)
    with pytest.raises(OperationConflictError):
        service.create_campaign_draft(campaign, NOW)
    assert repository.get_optional_tenant_record("other", "campaign", campaign.id) is None


def test_expiry_during_provider_lookup_is_rechecked_with_current_clock(tmp_path):
    _, _, _, provider, service, _ = approved_campaign(tmp_path)
    current_time = {"now": NOW}
    service.clock = lambda: current_time["now"]
    provider.before_template = lambda: current_time.update(now=NOW + timedelta(days=2))
    result = service.dispatch_due_approved_campaign_messages(NOW)
    assert provider.calls == 0
    assert "campaign_expired" in result[0]["reason"]


def test_existing_plugin_messages_contribute_to_customer_fatigue_cap(tmp_path):
    _, _, snapshots, provider, service, _ = approved_campaign(tmp_path)
    original = snapshots.source.collect_client_data

    def with_existing_messages(tenant_id, window):
        snapshot = original(tenant_id, window)
        snapshot.messages = [
            ConversationMessage(
                id=f"existing-plugin-{number}",
                contact_id="c1",
                occurred_at=NOW - timedelta(days=number + 1),
                direction="outbound",
                status="delivered",
            )
            for number in range(2)
        ]
        return snapshot

    snapshots.source.collect_client_data = with_existing_messages
    service.dispatch_due_approved_campaign_messages(NOW)
    assert provider.calls == 0
