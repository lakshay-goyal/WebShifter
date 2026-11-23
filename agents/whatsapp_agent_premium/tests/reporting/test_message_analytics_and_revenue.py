"""Regression coverage for message analytics and revenue."""

from datetime import UTC, datetime, timedelta

from whatsapp_agent_premium.data_models.collected_client_data import CollectedClientData
from whatsapp_agent_premium.data_models.commerce_records import (
    CustomerOrder,
)
from whatsapp_agent_premium.data_models.conversation_records import (
    ConversationInteraction,
    ConversationMessage,
)
from whatsapp_agent_premium.data_models.time_windows import TimeWindow
from whatsapp_agent_premium.reporting.performance_metric_calculations import (
    WhatsAppPerformanceMetricsCalculator,
)

NOW = datetime(2026, 11, 22, 12, tzinfo=UTC)

WINDOW = TimeWindow(start=NOW - timedelta(days=7), end=NOW)


def test_message_cohort_deduplicates_and_does_not_invent_reads():
    message = ConversationMessage(
        id="m1",
        contact_id="c1",
        occurred_at=NOW - timedelta(days=1),
        direction="outbound",
        status="delivered",
    )
    old = message.model_copy(update={"id": "old", "occurred_at": NOW - timedelta(days=10)})
    snapshot = CollectedClientData(
        tenant_id="t",
        messages=[message, message, old],
        capabilities={"delivery": True, "read": False},
    )
    result = WhatsAppPerformanceMetricsCalculator().calculate_performance_metrics(snapshot, WINDOW)
    assert result.metrics["attempted"] == 1
    assert result.metrics["delivery_rate"] == 1
    assert result.metrics["read_rate"] is None


def test_currency_and_observational_attribution_are_explicit():
    orders = [
        CustomerOrder(
            id="a",
            customer_id="x",
            created_at=NOW - timedelta(days=1),
            total=100,
            refunded=20,
            currency="INR",
            campaign_id="campaign",
        ),
        CustomerOrder(
            id="b", customer_id="x", created_at=NOW - timedelta(days=1), total=10, currency="USD"
        ),
    ]
    result = WhatsAppPerformanceMetricsCalculator().calculate_performance_metrics(
        CollectedClientData(tenant_id="t", orders=orders), WINDOW
    )
    assert result.metrics["net_revenue_by_currency"] == {"INR": "80", "USD": "10"}
    assert result.metrics["attributed_revenue_by_currency"] == {"INR": "80"}
    assert result.metrics["incremental_profit"] is None
    assert result.metrics["roi"] is None


def test_revenue_per_delivered_message_keeps_currency_separate():
    order = CustomerOrder(
        id="o",
        customer_id="customer",
        created_at=NOW - timedelta(days=1),
        total=200,
        currency="INR",
        campaign_id="campaign",
    )
    message = ConversationMessage(
        id="m",
        contact_id="c",
        occurred_at=NOW - timedelta(days=1),
        direction="outbound",
        status="delivered",
        campaign_id="campaign",
    )
    unrelated = message.model_copy(update={"id": "unrelated", "campaign_id": "other"})
    snapshot = CollectedClientData(
        tenant_id="t",
        orders=[order],
        messages=[message, unrelated],
        capabilities={"delivery": True},
    )
    assert WhatsAppPerformanceMetricsCalculator().calculate_performance_metrics(
        snapshot, WINDOW
    ).metrics["revenue_per_delivered_message_by_currency"] == {"INR": "200"}


def test_paths_ignore_duplicate_and_rejected_choices_and_track_handoff():
    interactions = [
        ConversationInteraction(
            id="a",
            contact_id="c",
            occurred_at=NOW - timedelta(hours=2),
            kind="choice",
            from_node="menu",
            to_node="help",
            accepted=True,
        ),
        ConversationInteraction(
            id="b",
            contact_id="c",
            occurred_at=NOW - timedelta(hours=1),
            kind="choice",
            from_node="menu",
            to_node="bad",
            accepted=False,
        ),
        ConversationInteraction(
            id="h", contact_id="c", occurred_at=NOW - timedelta(hours=1), kind="handoff_requested"
        ),
    ]
    result = WhatsAppPerformanceMetricsCalculator().calculate_performance_metrics(
        CollectedClientData(tenant_id="t", interactions=interactions * 2), WINDOW
    )
    assert result.metrics["paths"] == {"menu -> help": 1}
    assert result.metrics["invalid_choices"] == 1
    assert result.metrics["handoff_pending"] == 1


def test_receipt_order_does_not_downgrade_read_to_sent():
    message = ConversationMessage(
        id="m",
        contact_id="c",
        occurred_at=NOW - timedelta(days=1),
        direction="outbound",
        status="read",
    )
    late = message.model_copy(update={"status": "sent"})
    snapshot = CollectedClientData(
        tenant_id="t", messages=[message, late], capabilities={"read": True, "delivery": True}
    )
    assert (
        WhatsAppPerformanceMetricsCalculator()
        .calculate_performance_metrics(snapshot, WINDOW)
        .metrics["read_rate"]
        == 1
    )
