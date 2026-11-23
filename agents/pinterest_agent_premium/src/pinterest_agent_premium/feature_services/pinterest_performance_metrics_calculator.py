"""Pure arithmetic with half-open windows, coverage, deduplication and currency scope."""

from datetime import datetime
from decimal import Decimal

from ..domain_models.marketing_evidence_models import MerchantMarketingSnapshot


class PinterestPerformanceMetricsCalculator:
    def calculate_period_metrics(
        self, snapshot: MerchantMarketingSnapshot, start: datetime, end: datetime
    ) -> dict:
        if start.utcoffset() is None or end.utcoffset() is None or start >= end:
            raise ValueError("Reporting window must be timezone-aware and increasing")
        metrics = {}
        seen = {}
        daily_buckets = {}
        for row in snapshot.performance:
            if row.record_id in seen and row != seen[row.record_id]:
                raise ValueError("Conflicting performance duplicate")
            bucket = (row.pin_id, row.observed_at)
            if bucket in daily_buckets and row != daily_buckets[bucket]:
                raise ValueError("Overlapping daily performance bucket")
            daily_buckets[bucket] = row
            seen[row.record_id] = row
        rows = [row for row in seen.values() if start <= row.observed_at < end]
        for name in ("impressions", "saves", "outbound_clicks", "sessions", "add_to_carts"):
            values = [getattr(row, name) for row in rows]
            metrics[name] = (
                sum(values) if values and all(value is not None for value in values) else None
            )
        impressions = metrics["impressions"]
        for key, numerator in (("outbound_click_rate", "outbound_clicks"), ("save_rate", "saves")):
            metrics[key] = (
                metrics[numerator] / impressions
                if impressions and metrics[numerator] is not None
                else None
            )
        attributed_orders = {}
        for order in snapshot.orders:
            if order.attribution_source != "merchant_utm" or not start <= order.ordered_at < end:
                continue
            if order.order_id in attributed_orders and order != attributed_orders[order.order_id]:
                raise ValueError("Conflicting merchant order duplicate")
            attributed_orders[order.order_id] = order
        revenue = {}
        for order in attributed_orders.values():
            revenue[order.currency] = revenue.get(order.currency, Decimal(0)) + order.revenue
        spend = {}
        for row in rows:
            if row.ad_spend is not None:
                spend[row.currency] = spend.get(row.currency, Decimal(0)) + row.ad_spend
        metrics.update(
            {
                "attributed_orders": len(attributed_orders)
                if snapshot.orders_coverage_complete
                else None,
                "observed_attributed_orders": len(attributed_orders),
                "observed_revenue_by_currency": {
                    key: str(value) for key, value in sorted(revenue.items())
                },
                "observed_ad_spend_by_currency": {
                    key: str(value) for key, value in sorted(spend.items())
                },
                "orders_coverage_complete": snapshot.orders_coverage_complete,
                "attribution_source": "merchant_utm only; Pinterest and GA4 totals excluded to prevent double counting",
                "attribution_windows": sorted(
                    {order.attribution_window for order in attributed_orders.values()}
                ),
                "measurement_caveat": "Attributed orders are observational; no incremental lift, profit or cross-source addition is inferred.",
                "performance_rows_in_window": len(rows),
                "performance_coverage_caveat": "Sums supplied nonoverlapping UTC daily delta buckets only. Missing days/pins are unknown; never supply lifetime/cumulative snapshots.",
            }
        )
        sessions = metrics["sessions"]
        metrics["observed_order_per_session_ratio"] = (
            len(attributed_orders) / sessions
            if sessions and snapshot.orders_coverage_complete
            else None
        )
        return metrics
