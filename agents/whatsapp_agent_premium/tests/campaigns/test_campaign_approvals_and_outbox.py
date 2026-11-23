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
from whatsapp_agent_premium.data_models.marketing_campaign_records import (
    OutboundMarketingCampaign,
    WhatsAppMessageTemplate,
)
from whatsapp_agent_premium.data_models.time_windows import TimeWindow
from whatsapp_agent_premium.observability.audit_logging_and_tracing import (
    AuditLoggingAndTracingService,
)
from whatsapp_agent_premium.persistence.sqlite_tenant_repository import (
    SqliteTenantRecordRepository,
)
from whatsapp_agent_premium.privacy.customer_data_protection import (
    CustomerDataCollectionAndPrivacyService,
)

NOW = datetime(2026, 11, 22, 6, tzinfo=UTC)


class Source:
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
                    consent_evidence="explicit test opt-in",
                )
            ],
        )


class Provider:
    def __init__(self):
        self.calls = 0

    def get_current_template_approval(self, name, language):
        return WhatsAppMessageTemplate(
            name=name,
            language=language,
            category="MARKETING",
            status="APPROVED",
            body="Hello {{1}}",
            parameter_count=1,
            waba_id="waba",
        )

    def submit_whatsapp_message(self, request):
        from whatsapp_agent_premium.data_models.marketing_campaign_records import (
            WhatsAppSubmissionResult,
        )

        self.calls += 1
        return WhatsAppSubmissionResult(status="submitted", provider_id="wamid.test")


def setup(tmp_path):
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
    repo = SqliteTenantRecordRepository(tmp_path / "db.sqlite")
    snapshot = CustomerDataCollectionAndPrivacyService(Source(), repo)
    provider = Provider()
    service = CampaignApprovalAndDispatchService(
        tenant, repo, snapshot, provider, AuditLoggingAndTracingService(repo), clock=lambda: NOW
    )
    campaign = OutboundMarketingCampaign(
        id="campaign1",
        tenant_id="demo",
        objective="Survey",
        template_name="survey",
        language="en_US",
        contact_ids=["c1"],
        parameters={"c1": ["survey"]},
        scheduled_at=NOW,
        expires_at=NOW + timedelta(days=1),
        max_cost_per_message=Decimal(1),
        currency="INR",
    )
    return tenant, repo, snapshot, provider, service, campaign


def test_approval_outbox_and_duplicate_dispatch(tmp_path):
    _, repo, _, provider, service, campaign = setup(tmp_path)
    draft = service.create_campaign_draft(campaign, NOW)
    service.approve_reviewed_campaign(campaign.id, draft["digest"], "test operator", NOW)
    service.approve_reviewed_campaign(campaign.id, draft["digest"], "test operator", NOW)
    assert len(repo.list_tenant_records("demo", "outbox")) == 1
    assert service.dispatch_due_approved_campaign_messages(NOW)[0]["status"] == "submitted"
    service.dispatch_due_approved_campaign_messages(NOW)
    assert provider.calls == 1


def test_optout_after_approval_and_erasure_block_reimport(tmp_path):
    _, _repo, snapshot, provider, service, campaign = setup(tmp_path)
    draft = service.create_campaign_draft(campaign, NOW)
    service.approve_reviewed_campaign(campaign.id, draft["digest"], "operator", NOW)
    snapshot.suppress_contact_marketing("demo", "c1", "stop", NOW, phone="+919999999999")
    assert service.dispatch_due_approved_campaign_messages(NOW)[0]["status"] == "blocked"
    assert provider.calls == 0
    snapshot.erase_contact_and_dependent_records("demo", "c1", NOW)
    assert (
        snapshot.collect_client_data(
            "demo", TimeWindow(start=NOW - timedelta(days=7), end=NOW)
        ).contacts
        == []
    )


def test_editing_policy_invalidates_approval(tmp_path):
    tenant, _, _, provider, service, campaign = setup(tmp_path)
    draft = service.create_campaign_draft(campaign, NOW)
    service.approve_reviewed_campaign(campaign.id, draft["digest"], "operator", NOW)
    tenant.policy.monthly_budget = Decimal(20)
    assert service.dispatch_due_approved_campaign_messages(NOW)[0]["status"] == "blocked"
    assert provider.calls == 0


def test_mismatched_approval_digest_rejected(tmp_path):
    *_, service, campaign = setup(tmp_path)
    service.create_campaign_draft(campaign, NOW)
    with pytest.raises(OperationConflictError):
        service.approve_reviewed_campaign(campaign.id, "wrong", "operator", NOW)
