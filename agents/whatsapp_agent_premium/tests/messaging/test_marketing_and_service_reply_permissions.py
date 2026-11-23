"""Regression coverage for marketing and service reply permissions."""

from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest

from whatsapp_agent_premium.application.settings_models import (
    ClientTenantSettings,
    DataSourceSettings,
)
from whatsapp_agent_premium.data_models.collected_client_data import CollectedClientData
from whatsapp_agent_premium.data_models.commerce_records import CustomerContact, CustomerOrder
from whatsapp_agent_premium.data_models.conversation_records import CustomerActivityEvent
from whatsapp_agent_premium.data_models.marketing_campaign_records import (
    OutboundMarketingCampaign,
    WhatsAppMessageTemplate,
)
from whatsapp_agent_premium.messaging.send_permission_checks import WhatsAppSendPermissionChecker

NOW = datetime(2026, 11, 22, 6, tzinfo=UTC)


@pytest.fixture
def eligible():
    tenant = ClientTenantSettings(id="demo", name="Demo", sources=[DataSourceSettings(kind="json")])
    tenant.whatsapp.waba_id = "123"
    tenant.policy.allowed_countries = ["IN"]
    tenant.policy.monthly_budget = Decimal(100)
    tenant.policy.approved_rate_ceiling = Decimal(1)
    contact = CustomerContact(
        id="c1",
        phone="919876543210",
        country="IN",
        marketing_consent="granted",
        consent_at=NOW - timedelta(days=1),
        consent_evidence="form:v1",
    )
    campaign = OutboundMarketingCampaign(
        id="launch",
        tenant_id="demo",
        objective="launch",
        template_name="launch_v1",
        language="en_US",
        contact_ids=["c1"],
        parameters={"c1": ["Verified item"]},
        scheduled_at=NOW - timedelta(hours=1),
        expires_at=NOW + timedelta(days=1),
        max_cost_per_message=Decimal(1),
        currency="INR",
    )
    template = WhatsAppMessageTemplate(
        name="launch_v1",
        language="en_US",
        category="MARKETING",
        status="APPROVED",
        body="Explore {{1}}",
        parameter_count=1,
        waba_id="123",
    )
    snapshot = CollectedClientData(tenant_id="demo", collected_at=NOW, contacts=[contact])
    return tenant, campaign, contact, template, snapshot


def test_policy_allows_valid_approved_campaign(eligible):
    assert (
        WhatsAppSendPermissionChecker().check_marketing_message_permission(*eligible, NOW).allowed
    )


@pytest.mark.parametrize(
    "change,reason",
    [
        (lambda t, c, p, m, s: setattr(p, "marketing_consent", "unknown"), "consent_missing"),
        (lambda t, c, p, m, s: setattr(p, "consent_evidence", None), "consent_missing"),
        (
            lambda t, c, p, m, s: setattr(p, "consent_at", NOW + timedelta(days=1)),
            "consent_missing",
        ),
        (lambda t, c, p, m, s: setattr(p, "human_active", True), "human_takeover"),
        (lambda t, c, p, m, s: setattr(m, "status", "PAUSED"), "template_not_approved"),
        (lambda t, c, p, m, s: setattr(m, "category", "UTILITY"), "template_mismatch"),
        (lambda t, c, p, m, s: setattr(m, "waba_id", "other"), "template_mismatch"),
        (lambda t, c, p, m, s: setattr(p, "country", "US"), "destination_blocked"),
        (lambda t, c, p, m, s: setattr(s, "tenant_id", "other"), "tenant_mismatch"),
        (
            lambda t, c, p, m, s: setattr(s, "collected_at", NOW - timedelta(days=2)),
            "snapshot_stale",
        ),
        (lambda t, c, p, m, s: setattr(t.policy, "paused", True), "marketing_paused"),
        (lambda t, c, p, m, s: setattr(c, "scheduled_at", NOW + timedelta(hours=1)), "not_due"),
        (lambda t, c, p, m, s: setattr(c, "parameters", {}), "template_parameters"),
    ],
)
def test_policy_rejects_unsafe_inputs(eligible, change, reason):
    change(*eligible)
    decision = WhatsAppSendPermissionChecker().check_marketing_message_permission(*eligible, NOW)
    assert not decision.allowed
    assert reason in decision.reasons


def test_policy_budget_frequency_and_suppression(eligible):
    decision = WhatsAppSendPermissionChecker().check_marketing_message_permission(
        *eligible, NOW, recent_count=2, daily_count=100, spent=Decimal(100), suppressed=True
    )
    assert set(decision.reasons) >= {"suppressed", "frequency_cap", "daily_cap", "budget_exceeded"}


def test_declared_country_cannot_bypass_nanp_marketing_block(eligible):
    eligible[2].phone = "12025550123"
    decision = WhatsAppSendPermissionChecker().check_marketing_message_permission(*eligible, NOW)
    assert "destination_blocked" in decision.reasons
    assert "destination_phone_mismatch" in decision.reasons


def test_policy_handles_naive_clock_without_assuming_local_timezone(eligible):
    decision = WhatsAppSendPermissionChecker().check_marketing_message_permission(
        *eligible, NOW.replace(tzinfo=None)
    )
    assert decision.reasons == ["timezone_required"]


def test_freeform_future_inbound_does_not_open_window(eligible):
    tenant, _, contact, _, snapshot = eligible
    contact.last_inbound_at = NOW + timedelta(seconds=1)
    assert (
        "service_window_closed"
        in WhatsAppSendPermissionChecker()
        .check_requested_service_reply_permission(tenant, contact, snapshot, NOW)
        .reasons
    )


def test_policy_cancels_completed_checkout(eligible):
    _tenant, campaign, _contact, _template, snapshot = eligible
    campaign.checkout_token = "checkout-token"
    snapshot.orders = [
        CustomerOrder(
            id="o",
            customer_id="customer",
            created_at=NOW,
            total=1,
            currency="INR",
            checkout_token="checkout-token",
        )
    ]
    assert (
        "checkout_completed"
        in WhatsAppSendPermissionChecker()
        .check_marketing_message_permission(*eligible, NOW)
        .reasons
    )


def test_policy_suppresses_opt_out_event_before_persisted_ledger(eligible):
    *_, snapshot = eligible
    snapshot.events = [
        CustomerActivityEvent(id="stop", kind="contact.opted_out", contact_id="c1", occurred_at=NOW)
    ]
    assert (
        "suppressed"
        in WhatsAppSendPermissionChecker()
        .check_marketing_message_permission(*eligible, NOW)
        .reasons
    )


def test_freeform_exact_window_boundary_and_handoff(eligible):
    tenant, _, contact, _, snapshot = eligible
    contact.last_inbound_at = NOW - timedelta(hours=24)
    assert (
        not WhatsAppSendPermissionChecker()
        .check_requested_service_reply_permission(tenant, contact, snapshot, NOW)
        .allowed
    )
    contact.last_inbound_at = NOW - timedelta(hours=23)
    assert (
        WhatsAppSendPermissionChecker()
        .check_requested_service_reply_permission(tenant, contact, snapshot, NOW)
        .allowed
    )
    contact.human_active = True
    assert (
        not WhatsAppSendPermissionChecker()
        .check_requested_service_reply_permission(tenant, contact, snapshot, NOW)
        .allowed
    )
