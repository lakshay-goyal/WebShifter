"""Regression coverage for evidence based journey proposals."""

from datetime import UTC, datetime, timedelta

from whatsapp_agent_premium.campaigns.customer_journey_planning import (
    CustomerJourneyCampaignPlanner,
)
from whatsapp_agent_premium.data_models.collected_client_data import CollectedClientData
from whatsapp_agent_premium.data_models.commerce_records import (
    CatalogProduct,
    CustomerContact,
)
from whatsapp_agent_premium.data_models.conversation_records import (
    CustomerActivityEvent,
)
from whatsapp_agent_premium.data_models.time_windows import TimeWindow

NOW = datetime(2026, 11, 22, 12, tzinfo=UTC)

WINDOW = TimeWindow(start=NOW - timedelta(days=7), end=NOW)


def test_recovery_requires_confirmed_abandonment_and_purchase_cancels():
    contact = CustomerContact(
        id="c", marketing_consent="granted", consent_evidence="form", consent_at=NOW
    )
    created = CustomerActivityEvent(
        id="create",
        kind="checkout.created",
        occurred_at=NOW - timedelta(hours=3),
        contact_id="c",
        checkout_token="token",
    )
    abandoned = created.model_copy(update={"id": "abandoned", "kind": "checkout.abandoned"})
    planner = CustomerJourneyCampaignPlanner()
    assert not planner.propose_customer_journey_campaigns(
        CollectedClientData(tenant_id="t", contacts=[contact], events=[created]), NOW
    )
    briefs = planner.propose_customer_journey_campaigns(
        CollectedClientData(tenant_id="t", contacts=[contact], events=[abandoned]), NOW
    )
    assert briefs[0]["objective"] == "checkout_recovery"
    completed = created.model_copy(update={"id": "done", "kind": "checkout.completed"})
    assert not planner.propose_customer_journey_campaigns(
        CollectedClientData(tenant_id="t", contacts=[contact], events=[abandoned, completed]), NOW
    )


def test_unknown_or_revoked_consent_is_never_an_audience():
    event = CustomerActivityEvent(
        id="e",
        kind="back_in_stock.requested",
        occurred_at=NOW - timedelta(hours=1),
        contact_id="c",
        product_ids=["p"],
    )
    product = CatalogProduct(id="p", title="Shoe", price=100, currency="INR", available=True)
    for consent in ("unknown", "revoked"):
        snapshot = CollectedClientData(
            tenant_id="t",
            contacts=[CustomerContact(id="c", marketing_consent=consent)],
            products=[product],
            events=[event],
        )
        assert not CustomerJourneyCampaignPlanner().propose_customer_journey_campaigns(
            snapshot, NOW
        )


def test_future_events_do_not_trigger_campaigns():
    contact = CustomerContact(
        id="c", marketing_consent="granted", consent_evidence="form", consent_at=NOW
    )
    event = CustomerActivityEvent(
        id="e",
        kind="checkout.abandoned",
        occurred_at=NOW + timedelta(days=1),
        contact_id="c",
        checkout_token="t",
    )
    assert (
        CustomerJourneyCampaignPlanner().propose_customer_journey_campaigns(
            CollectedClientData(tenant_id="t", contacts=[contact], events=[event]), NOW
        )
        == []
    )
