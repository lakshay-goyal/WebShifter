from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest

from email_agent_premium.analytics import (
    AttributionService,
    ExperimentService,
    JourneyPlanner,
    MetricCalculator,
    PremiumAnalysisService,
    ProductRecommendationService,
    RfmSegmentationService,
)
from email_agent_premium.analytics.experiments import ExperimentObservation
from email_agent_premium.analytics.journeys import CampaignCalendarService
from email_agent_premium.domain import (
    Customer,
    Event,
    Message,
    Order,
    Period,
    Product,
    Snapshot,
    TenantConfig,
)

NOW = datetime(2026, 11, 22, 12, tzinfo=UTC)
PERIOD = Period(start=NOW - timedelta(days=7), end=NOW)


def config(**kwargs):
    return TenantConfig(id="demo", name="Demo", sources=[], **kwargs)


def snapshot(**kwargs):
    return Snapshot(
        tenant_id="demo",
        collected_at=NOW,
        coverage={key: True for key in ("orders", "customers", "products", "events", "messages")},
        **kwargs,
    )


def message(id="m1", campaign_id="c1", customer_id="u1", sent_at=None, **kwargs):
    return Message(
        id=id,
        campaign_id=campaign_id,
        customer_id=customer_id,
        sent_at=sent_at or PERIOD.start,
        **kwargs,
    )


def event(id="e1", kind="clicked", message_id="m1", at=None, **kwargs):
    return Event(
        id=id,
        kind=kind,
        message_id=message_id,
        occurred_at=at or PERIOD.start + timedelta(hours=1),
        **kwargs,
    )


def order(id="o1", customer_id="u1", at=None, total="100", **kwargs):
    return Order(
        id=id,
        customer_id=customer_id,
        occurred_at=at or PERIOD.start + timedelta(days=1),
        total=Decimal(total),
        currency=kwargs.pop("currency", "USD"),
        **kwargs,
    )


def product(id="p1", price="20", **kwargs):
    return Product(
        id=id,
        title=id,
        url=f"https://store.example/products/{id}",
        price=price,
        currency="USD",
        available=kwargs.pop("available", True),
        inventory=kwargs.pop("inventory", 10),
        **kwargs,
    )


def test_metrics_deduplicate_and_observe_half_open_boundaries():
    sent = message()
    delivered = event("d1", "delivered")
    click = event()
    opened = event("open", "opened", at=PERIOD.start + timedelta(minutes=10))
    result = MetricCalculator(config()).calculate(
        snapshot(
            messages=[sent, sent, message("end", sent_at=PERIOD.end)],
            events=[
                delivered,
                delivered,
                click,
                click,
                opened,
                event("late", "opened", at=PERIOD.end),
                event("early", "opened", at=PERIOD.start - timedelta(seconds=1)),
            ],
        ),
        PERIOD,
    )
    assert result["sent"] == result["delivered"] == result["unique_clicks"] == 1
    assert result["click_rate"] == result["observed_open_rate"] == 1.0
    assert result["mean_seconds_to_first_observed_open"] == 600
    assert result["active_reading_seconds"] is None


def test_known_automation_mismatches_and_unknown_tracking():
    data = snapshot(
        messages=[message()],
        events=[
            event("auto", "opened", properties={"privacy_prefetch": True}),
            event("bad", "clicked", customer_id="different"),
            event("real", "clicked"),
        ],
    )
    data.coverage["opened"] = False
    result = MetricCalculator(config()).calculate(data, PERIOD)
    assert result["unique_observed_opens"] is None
    assert result["click_rate"] is None  # no delivered denominator
    assert result["unique_clicks"] == 1
    assert result["automated_engagement_events_excluded"] == 1
    assert result["mismatched_events_excluded"] == 1
    data.coverage["events"] = False
    assert MetricCalculator(config()).calculate(data, PERIOD)["unique_clicks"] is None


def test_missing_message_ledger_keeps_dependent_counts_and_attribution_unknown():
    data = snapshot(orders=[order()], events=[event()])
    data.coverage["messages"] = False
    result = MetricCalculator(config()).calculate(data, PERIOD)
    assert result["sent"] is result["delivered"] is result["unique_clicks"] is None
    assert result["attributed_revenue"] is None


def test_attribution_uses_last_preorder_click_exact_customer_and_window():
    messages = [message(), message("m2", campaign_id="c2"), message("m3", customer_id="u2")]
    clicks = [
        event(),
        event("later", message_id="m2", at=PERIOD.start + timedelta(hours=3)),
        event("wrong", message_id="m3", customer_id="u1", at=PERIOD.start + timedelta(hours=4)),
        event("future", at=PERIOD.end),
    ]
    first = order(refunded="20")
    data = snapshot(
        messages=messages,
        events=clicks,
        orders=[
            first,
            first,
            order("bad-status", status="pending"),
            order("different-currency", currency="EUR"),
            order("wrong-customer", customer_id="u3"),
            order("at-end", at=PERIOD.end),
        ],
    )
    result = AttributionService("USD").attribute(data, PERIOD)
    assert result["orders"] == 1
    assert result["revenue"] == "80"
    assert result["campaign_revenue"] == {"c2": "80"}
    assert result["contribution"] is None
    assert result["order_ids"] == ["o1"]


def test_attribution_window_and_no_double_count_across_campaigns():
    previous_message = message(sent_at=PERIOD.start - timedelta(days=8))
    data = snapshot(
        messages=[previous_message],
        events=[event(at=PERIOD.start - timedelta(days=7))],
        orders=[order(at=PERIOD.start)],
    )
    assert AttributionService("USD", 7).attribute(data, PERIOD)["orders"] == 1
    assert AttributionService("USD", 6).attribute(data, PERIOD)["orders"] == 0
    report = PremiumAnalysisService(config()).analyze(data, PERIOD)
    assert report.campaigns["c1"]["attributed_revenue"] == "100"
    assert "net_revenue" not in report.campaigns["c1"]


def test_campaign_revenue_ratios_use_global_last_touch_assignment():
    data = snapshot(
        messages=[message(), message("m2", campaign_id="c2")],
        events=[event(), event("later", message_id="m2", at=PERIOD.start + timedelta(hours=2))],
        orders=[order()],
    )
    result = PremiumAnalysisService(config()).analyze(data, PERIOD)
    assert result.campaigns["c1"]["attributed_revenue"] == "0"
    assert result.campaigns["c1"]["revenue_per_sent"] == "0"
    assert result.campaigns["c1"]["attributed_order_rate_per_sent"] == 0
    assert result.campaigns["c2"]["revenue_per_sent"] == "100"


def test_same_length_previous_period_costs_refunds_and_currency_exclusion():
    data = snapshot(
        messages=[message(sending_cost="0.02")],
        orders=[
            order(refunded="10", discount="5"),
            order("previous", at=PERIOD.start - timedelta(days=1), total="50"),
            order("eur", currency="EUR", total="1000"),
        ],
    )
    result = PremiumAnalysisService(config()).analyze(data, PERIOD)
    assert result.metrics["net_revenue"] == "90"
    assert result.previous_metrics["net_revenue"] == "50"
    assert result.changes["net_revenue"]["absolute"] == "40"
    assert result.metrics["sending_cost"] == "0.02"
    assert result.metrics["net_attributed_contribution"] is None
    assert result.metrics["repeat_buyers"] == 1
    assert any("EUR" in limitation for limitation in result.limitations)
    assert result.metrics["incremental_revenue"] is None


def test_segmentation_observed_history_and_no_history_not_prospect_claim():
    customers = [Customer(id="u1"), Customer(id="u2"), Customer(id="u3")]
    data = snapshot(
        customers=customers,
        orders=[
            order("old", at=NOW - timedelta(days=100), total="300", discount="1"),
            order("old2", at=NOW - timedelta(days=90), total="200", discount="1"),
            order("old3", at=NOW - timedelta(days=80), total="10"),
            order("new", customer_id="u2", at=NOW - timedelta(days=1)),
        ],
    )
    segments = {
        item.name: item.customer_ids for item in RfmSegmentationService("USD").segment(data, NOW)
    }
    assert segments["at_risk_customers"] == ["u1"]
    assert segments["loyal_customers"] == ["u1"]
    assert segments["high_value_customers"] == ["u1"]
    assert segments["discount_sensitive_customers"] == ["u1"]
    assert segments["new_customers"] == ["u2"]
    assert segments["prospects"] == ["u3"]
    data.coverage["orders"] = False
    assert RfmSegmentationService("USD").segment(data, NOW) == []


def test_recommendations_require_known_stock_currency_and_verified_https_catalog():
    data = snapshot(
        customers=[Customer(id="u1")],
        products=[
            product("owned", categories=["care"]),
            product("related", categories=["care"]),
            product("popular"),
            product("sold-out", inventory=0),
            product("unknown", inventory=None),
        ],
        orders=[order(product_ids=["owned"])],
    )
    result = ProductRecommendationService("USD").recommend(data, NOW)
    assert result["u1"] == ["related", "popular"]


def test_experiment_stability_samples_and_closed_window_requirements():
    experiment = ExperimentService(minimum_per_arm=10)
    first = [experiment.assign("tenant", "experiment", str(index)) for index in range(100)]
    assert first == [experiment.assign("tenant", "experiment", str(index)) for index in range(100)]
    assert first != [experiment.assign("another", "experiment", str(index)) for index in range(100)]
    observations = [ExperimentObservation(str(index), "control", False) for index in range(20)]
    observations += [ExperimentObservation(str(index + 20), "variant", True) for index in range(20)]
    assert experiment.evaluate(observations)["winner"] is None
    assert experiment.evaluate(observations, window_closed=True)["winner"] == "variant"
    assert experiment.evaluate(observations[:5], window_closed=True)["winner"] is None
    duplicate = observations + [observations[0]]
    assert experiment.evaluate(duplicate)["arms"]["control"]["participants"] == 20
    with pytest.raises(ValueError, match="Conflicting"):
        experiment.evaluate(observations + [ExperimentObservation("0", "variant", True)])


def test_journey_cancel_recovery_and_require_consent_factual_stock_interest():
    cfg = config()
    data = snapshot(
        customers=[
            Customer(id="u1", email="a@example.com", marketing_consent=True),
            Customer(id="u2", email="b@example.com", marketing_consent=None),
        ],
        products=[product()],
        orders=[order(at=NOW - timedelta(hours=1))],
        events=[
            event(
                "browse",
                "viewed",
                customer_id="u1",
                at=NOW - timedelta(hours=2),
                properties={"product_id": "p1"},
            ),
            event(
                "stock",
                "back_in_stock",
                customer_id="u1",
                at=NOW - timedelta(hours=2),
                properties={"product_id": "p1"},
            ),
            event(
                "stock-u2",
                "back_in_stock",
                customer_id="u2",
                at=NOW - timedelta(hours=2),
                properties={"product_id": "p1", "requested_notification": True},
            ),
        ],
    )
    analysis = PremiumAnalysisService(cfg).analyze(data, PERIOD)
    plans = JourneyPlanner(cfg).plan(data, analysis, NOW)
    assert "browse_recovery" not in {plan.brief.kind for plan in plans}
    assert "back_in_stock" not in {plan.brief.kind for plan in plans}
    data.events.append(
        event(
            "stock-yes",
            "back_in_stock",
            customer_id="u1",
            at=NOW,
            properties={"product_id": "p1", "requested_notification": True},
        )
    )
    assert "back_in_stock" in {
        plan.brief.kind for plan in JourneyPlanner(cfg).plan(data, analysis, NOW)
    }


def test_replenishment_does_not_repeat_after_new_order_and_calendar_uses_approved_dates():
    cfg = config(
        approved_facts={
            "newsletter.date": (NOW + timedelta(days=3)).isoformat(),
            "newsletter.objective": "Approved brand update",
        }
    )
    data = snapshot(
        customers=[Customer(id="u1", email="a@example.com", marketing_consent=True)],
        products=[product(replenishment_days=30)],
        orders=[
            order("old", at=NOW - timedelta(days=31), product_ids=["p1"]),
            order("new", at=NOW - timedelta(days=1), product_ids=["p1"]),
        ],
    )
    plans = JourneyPlanner(cfg).plan(data, PremiumAnalysisService(cfg).analyze(data, PERIOD), NOW)
    assert "replenishment" not in {plan.brief.kind for plan in plans}
    assert "newsletter" in {plan.brief.kind for plan in plans}
    assert CampaignCalendarService().plan(config(), NOW) == []


def test_tenant_boundaries_enforced():
    with pytest.raises(ValueError, match="tenant"):
        PremiumAnalysisService(config()).analyze(
            snapshot().model_copy(update={"tenant_id": "other"}), PERIOD
        )


def test_welcome_requires_recent_verified_subscription_and_current_consent():
    cfg = config(approved_facts={"welcome.information": "Explore our published collection."})
    data = snapshot(
        customers=[
            Customer(id="u1", email="a@example.com", marketing_consent=True),
            Customer(id="u2", email="b@example.com", marketing_consent=False),
            Customer(id="u3", email="c@example.com", marketing_consent=True),
        ],
        events=[
            event("s1", "subscribed", customer_id="u1", at=NOW - timedelta(days=1)),
            event("s2", "subscribed", customer_id="u2", at=NOW - timedelta(days=1)),
            event("s3", "subscribed", customer_id="u3", at=NOW - timedelta(days=8)),
        ],
    )
    plans = JourneyPlanner(cfg).plan(data, PremiumAnalysisService(cfg).analyze(data, PERIOD), NOW)
    welcome = [plan for plan in plans if plan.brief.kind == "welcome"]
    assert len(welcome) == 1
    assert welcome[0].customer_ids == ["u1"]
    assert welcome[0].brief.verified_facts == cfg.approved_facts
    assert welcome[0].evidence == ["event:s1"]


def test_post_purchase_marketing_uses_real_purchase_and_requires_care_review_facts():
    cfg = config(
        approved_facts={
            "product_care.p1.instructions": "Clean with a soft dry cloth.",
            "review_request.instructions": "Share an honest review on the store's published product page.",
        }
    )
    data = snapshot(
        customers=[Customer(id="u1", email="a@example.com", marketing_consent=True)],
        products=[product()],
        orders=[order(at=NOW - timedelta(days=1), product_ids=["p1"])],
    )
    plans = JourneyPlanner(cfg).plan(data, PremiumAnalysisService(cfg).analyze(data, PERIOD), NOW)
    grouped = {plan.brief.kind: plan for plan in plans}
    assert {"post_purchase_thanks", "product_care", "review_request"} <= set(grouped)
    assert grouped["product_care"].brief.verified_facts == {
        "product_care.p1.instructions": "Clean with a soft dry cloth.",
    }
    assert "do not repeat an order confirmation" in grouped["post_purchase_thanks"].brief.objective
    no_facts = config()
    plain = JourneyPlanner(no_facts).plan(
        data, PremiumAnalysisService(no_facts).analyze(data, PERIOD), NOW
    )
    assert "post_purchase_thanks" in {plan.brief.kind for plan in plain}
    assert "product_care" not in {plan.brief.kind for plan in plain}
    assert "review_request" not in {plan.brief.kind for plan in plain}
    data.orders = [order(at=NOW - timedelta(days=8), product_ids=["p1"])]
    old = JourneyPlanner(cfg).plan(data, PremiumAnalysisService(cfg).analyze(data, PERIOD), NOW)
    assert not {"post_purchase_thanks", "product_care", "review_request"} & {
        plan.brief.kind for plan in old
    }


def test_recovery_objectives_adapt_to_observed_segment_without_inventing_discount():
    cfg = config(approved_facts={"support.contact": "Use the store's published support page."})
    customers = [
        Customer(id=f"u{index}", email=f"u{index}@example.com", marketing_consent=True)
        for index in range(1, 4)
    ]
    data = snapshot(
        customers=customers,
        products=[product()],
        orders=[
            order("loyal1", customer_id="u2", at=NOW - timedelta(days=20), total="10"),
            order("loyal2", customer_id="u2", at=NOW - timedelta(days=10), total="10"),
            order("high", customer_id="u3", at=NOW - timedelta(days=20), total="600"),
        ],
        events=[
            event(
                f"browse{index}",
                "viewed",
                customer_id=f"u{index}",
                at=NOW - timedelta(hours=1),
                properties={"product_id": "p1"},
            )
            for index in range(1, 4)
        ],
    )
    plans = JourneyPlanner(cfg).plan(data, PremiumAnalysisService(cfg).analyze(data, PERIOD), NOW)
    recovery = {
        plan.customer_ids[0]: plan for plan in plans if plan.brief.kind == "browse_recovery"
    }
    assert "Build trust" in recovery["u1"].brief.objective
    assert "personalized reminder" in recovery["u2"].brief.objective
    assert "concierge-style" in recovery["u3"].brief.objective
    assert all("discount" in plan.brief.objective for plan in recovery.values())
    assert recovery["u3"].brief.verified_facts == cfg.approved_facts
    assert "segment:high_value_customers" in recovery["u3"].evidence
