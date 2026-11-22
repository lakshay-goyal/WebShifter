"""Identify destinations worth reviewing without claiming a causal conversion defect."""

from datetime import datetime

from ..domain_models.marketing_evidence_models import MerchantMarketingSnapshot


class PinterestLandingPageOpportunityService:
    def __init__(self, minimum_observed_clicks: int = 50, maximum_observed_orders: int = 1):
        if minimum_observed_clicks < 1 or maximum_observed_orders < 0:
            raise ValueError("Landing-page review thresholds must be nonnegative")
        self._minimum_clicks = minimum_observed_clicks
        self._maximum_orders = maximum_observed_orders

    def identify_landing_page_review_opportunities(
        self, snapshot: MerchantMarketingSnapshot, start: datetime, end: datetime
    ) -> list[dict]:
        if start.utcoffset() is None or end.utcoffset() is None or start >= end:
            raise ValueError("Landing-page review needs an increasing timezone-aware window")
        daily_rows = {}
        for row in snapshot.performance:
            key = (row.pin_id, row.observed_at)
            if key in daily_rows and row != daily_rows[key]:
                raise ValueError("Conflicting product daily metrics cannot inform page review")
            daily_rows[key] = row
        merchant_orders = {}
        for order in snapshot.orders:
            if order.attribution_source != "merchant_utm" or not start <= order.ordered_at < end:
                continue
            if order.order_id in merchant_orders and order != merchant_orders[order.order_id]:
                raise ValueError("Conflicting order evidence cannot inform page review")
            merchant_orders[order.order_id] = order
        product_order_coverage = snapshot.orders_coverage_complete and all(
            order.product_ids for order in merchant_orders.values()
        )
        opportunities = []
        for product in snapshot.products:
            rows = [
                row
                for row in daily_rows.values()
                if row.product_id == product.product_id and start <= row.observed_at < end
            ]
            clicks = sum(row.outbound_clicks or 0 for row in rows)
            if clicks < self._minimum_clicks:
                continue
            orders = sum(
                product.product_id in order.product_ids for order in merchant_orders.values()
            )
            if product_order_coverage and orders > self._maximum_orders:
                continue
            opportunities.append(
                {
                    "product_id": product.product_id,
                    "destination_url": product.product_url,
                    "observed_outbound_clicks_lower_bound": clicks,
                    "observed_attributed_orders": orders if product_order_coverage else None,
                    "finding": (
                        "review_destination_for_high_clicks_and_few_observed_orders"
                        if product_order_coverage
                        else "verify_product_attribution_before_assessing_conversion"
                    ),
                    "review_actions": [
                        "Verify product-level UTM attribution and consent-aware purchase tracking",
                        "Inspect mobile loading, product facts and current stock",
                        "Review price, shipping transparency and checkout friction",
                    ],
                    "measurement_caveat": (
                        "Outbound clicks are not store sessions. This is a review hypothesis, "
                        "not proof of a landing-page defect, conversion rate or incremental loss. "
                        "Orders containing several products can appear in several product reviews."
                    ),
                }
            )
        return opportunities
