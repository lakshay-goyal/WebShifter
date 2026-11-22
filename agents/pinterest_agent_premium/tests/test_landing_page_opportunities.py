"""A high-click destination is a diagnostic hypothesis, never a fabricated causal result."""

from datetime import datetime, timezone

import pytest

from pinterest_agent_premium.domain_models.marketing_evidence_models import (
    AttributedStoreOrderEvidence,
    MerchantMarketingSnapshot,
    PinPerformanceEvidence,
    ProductCatalogRecord,
)
from pinterest_agent_premium.feature_services.pinterest_landing_page_opportunity_service import (
    PinterestLandingPageOpportunityService,
)

START = datetime(2026, 11, 20, tzinfo=timezone.utc)
END = datetime(2026, 11, 21, tzinfo=timezone.utc)


def create_snapshot(*, clicks=80, orders=(), coverage=True, product_id="table-1"):
    product = ProductCatalogRecord(
        product_id="table-1",
        title="Oak table",
        category="Living room",
        product_url="https://merchant.example/products/table",
        image_url="https://merchant.example/table.jpg",
        price="10.00",
        currency="USD",
        stock_quantity=2,
    )
    row = PinPerformanceEvidence(
        record_id="day-1",
        pin_id="1234",
        product_id=product_id,
        observed_at=START,
        impressions=1000,
        outbound_clicks=clicks,
    )
    return MerchantMarketingSnapshot(
        tenant_id="merchant-a",
        collected_at=END,
        products=(product,),
        performance=(row, row),
        orders=orders,
        orders_coverage_complete=coverage,
    )


def create_order(order_id, *, product_ids=("table-1",), attribution_source="merchant_utm"):
    return AttributedStoreOrderEvidence(
        order_id=order_id,
        ordered_at=START,
        revenue="10.00",
        currency="USD",
        attribution_source=attribution_source,
        attribution_window="merchant session",
        product_ids=product_ids,
    )


def test_high_clicks_and_few_observed_orders_prompt_review_without_causality():
    snapshot = create_snapshot(orders=(create_order("order-1"),))
    findings = PinterestLandingPageOpportunityService().identify_landing_page_review_opportunities(
        snapshot, START, END
    )
    assert len(findings) == 1
    assert findings[0]["observed_outbound_clicks_lower_bound"] == 80
    assert findings[0]["observed_attributed_orders"] == 1
    assert "not proof" in findings[0]["measurement_caveat"]


@pytest.mark.parametrize(
    "coverage,orders",
    [
        (False, ()),
        (True, (create_order("unmapped", product_ids=()),)),
    ],
)
def test_missing_order_or_product_coverage_remains_unknown(coverage, orders):
    snapshot = create_snapshot(coverage=coverage, orders=orders)
    findings = PinterestLandingPageOpportunityService().identify_landing_page_review_opportunities(
        snapshot, START, END
    )
    assert findings[0]["observed_attributed_orders"] is None
    assert findings[0]["finding"].startswith("verify_product_attribution")


@pytest.mark.parametrize(
    "snapshot",
    [
        create_snapshot(clicks=30),
        create_snapshot(product_id="account_aggregate"),
        create_snapshot(orders=(create_order("one"), create_order("two"))),
    ],
)
def test_low_clicks_account_totals_and_many_orders_do_not_trigger_page_defect_claim(snapshot):
    assert not PinterestLandingPageOpportunityService().identify_landing_page_review_opportunities(
        snapshot, START, END
    )


def test_other_attribution_systems_do_not_double_count_merchant_orders():
    snapshot = create_snapshot(
        orders=(
            create_order("one"),
            create_order("one", attribution_source="pinterest"),
        )
    )
    findings = PinterestLandingPageOpportunityService().identify_landing_page_review_opportunities(
        snapshot, START, END
    )
    assert findings[0]["observed_attributed_orders"] == 1
