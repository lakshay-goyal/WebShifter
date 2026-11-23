"""Metric computation has no network, persistence or model dependencies."""

from __future__ import annotations

from collections import Counter, defaultdict
from datetime import datetime, timedelta
from decimal import Decimal, InvalidOperation
from typing import Any, Protocol
from urllib.parse import urlsplit

from ..domain import (
    Analysis,
    Event,
    Finding,
    Message,
    Order,
    Period,
    Segment,
    Snapshot,
    TenantConfig,
)


def _unique(records: list[Any]) -> list[Any]:
    # Repeated ingestion must not increase totals. A source must supply stable IDs.
    return list({record.id: record for record in records}.values())


def _paid(order: Order) -> bool:
    return order.status.lower() in {
        "paid",
        "processing",
        "completed",
        "partially_refunded",
        "refunded",
    }


def _net(order: Order) -> Decimal:
    if order.status.lower() == "refunded":
        return Decimal(0)
    return max(Decimal(0), order.total - order.refunded)


def _automated(event: Event) -> bool:
    return any(
        event.properties.get(key) is True
        for key in (
            "bot",
            "is_bot",
            "automated",
            "machine",
            "privacy_prefetch",
        )
    )


def _covered(snapshot: Snapshot, kind: str) -> bool:
    return snapshot.coverage.get(kind, snapshot.coverage.get("events", False))


def _ratio(numerator: int, denominator: int, available: bool = True) -> float | None:
    return numerator / denominator if available and denominator else None


class AttributionService:
    """One last observed non-automated click per order, within the configured window."""

    def __init__(self, currency: str, window_days: int = 7):
        self.currency = currency
        self.window = timedelta(days=window_days)

    def attribute(self, snapshot: Snapshot, period: Period) -> dict[str, Any]:
        messages = {message.id: message for message in _unique(snapshot.messages)}
        clicks: dict[str, list[tuple[Event, Message]]] = defaultdict(list)
        for event in _unique(snapshot.events):
            message = messages.get(event.message_id)
            if event.kind != "clicked" or _automated(event) or message is None:
                continue
            if message.category != "marketing" or event.occurred_at < message.sent_at:
                continue
            if event.customer_id is not None and event.customer_id != message.customer_id:
                continue
            if event.campaign_id is not None and event.campaign_id != message.campaign_id:
                continue
            clicks[message.customer_id].append((event, message))

        revenue = Decimal(0)
        campaign_revenue: dict[str, Decimal] = defaultdict(Decimal)
        campaign_orders: Counter[str] = Counter()
        attributed_order_ids: list[str] = []
        contribution: Decimal | None = Decimal(0)
        discounts = Decimal(0)
        for order in _unique(snapshot.orders):
            if not period.start <= order.occurred_at < period.end:
                continue
            if order.currency != self.currency or not _paid(order) or _net(order) <= 0:
                continue
            candidates = [
                (event, message)
                for event, message in clicks.get(order.customer_id, [])
                if order.occurred_at - self.window <= event.occurred_at <= order.occurred_at
            ]
            if not candidates:
                continue
            event, message = max(candidates, key=lambda pair: (pair[0].occurred_at, pair[0].id))
            amount = _net(order)
            revenue += amount
            campaign_revenue[message.campaign_id] += amount
            campaign_orders[message.campaign_id] += 1
            attributed_order_ids.append(order.id)
            discounts += order.discount
            if contribution is not None:
                contribution = (
                    contribution + order.contribution
                    if order.contribution is not None and order.refunded == 0
                    else None
                )
        available = (
            snapshot.coverage.get("orders", False)
            and snapshot.coverage.get("messages", False)
            and _covered(snapshot, "clicked")
        )
        return {
            "available": available,
            "revenue": str(revenue) if available else None,
            "orders": len(attributed_order_ids) if available else None,
            "order_ids": sorted(attributed_order_ids),
            "campaign_revenue": {key: str(value) for key, value in campaign_revenue.items()},
            "campaign_orders": dict(campaign_orders),
            "contribution": str(contribution) if available and contribution is not None else None,
            "discount_expense": str(discounts) if available else None,
            "method": "last observed non-automated click; not incremental revenue",
        }


class MetricCalculator:
    """Send-cohort engagement and order-period business metrics with explicit denominators."""

    def __init__(self, config: TenantConfig, attribution: AttributionService | None = None):
        self.config = config
        self.attribution = attribution or AttributionService(
            config.currency, config.attribution_days
        )

    def calculate(self, snapshot: Snapshot, period: Period) -> dict[str, Any]:
        messages = {
            message.id: message
            for message in _unique(snapshot.messages)
            if period.start <= message.sent_at < period.end and message.category == "marketing"
        }
        by_kind: dict[str, set[str]] = defaultdict(set)
        open_times: dict[str, datetime] = {}
        automated_events = 0
        ignored_mismatches = 0
        for event in _unique(snapshot.events):
            message = messages.get(event.message_id)
            if message is None or not message.sent_at <= event.occurred_at < period.end:
                continue
            if (event.customer_id is not None and event.customer_id != message.customer_id) or (
                event.campaign_id is not None and event.campaign_id != message.campaign_id
            ):
                ignored_mismatches += 1
                continue
            if event.kind in {"opened", "clicked"} and _automated(event):
                automated_events += 1
                continue
            by_kind[event.kind].add(message.id)
            if event.kind == "opened":
                open_times[message.id] = min(
                    event.occurred_at, open_times.get(message.id, event.occurred_at)
                )

        sent = len(messages)
        delivered = len(by_kind["delivered"])
        # A click need not have a delivery event in an incomplete provider feed. The
        # rate uses only delivered message IDs so its numerator matches its cohort.
        clicked_delivered = by_kind["clicked"] & by_kind["delivered"]
        opened_delivered = by_kind["opened"] & by_kind["delivered"]
        all_orders = [
            order
            for order in _unique(snapshot.orders)
            if _paid(order)
            and order.currency == self.config.currency
            and order.occurred_at < period.end
        ]
        orders = [order for order in all_orders if period.start <= order.occurred_at < period.end]
        previous_buyers = {
            order.customer_id
            for order in all_orders
            if order.occurred_at < period.start and _net(order) > 0
        }
        current_buyers = {order.customer_id for order in orders if _net(order) > 0}
        net_revenue = sum((_net(order) for order in orders), Decimal(0))
        attribution = self.attribution.attribute(snapshot, period)
        orders_covered = snapshot.coverage.get("orders", False)
        messages_covered = snapshot.coverage.get("messages", False)

        def tracked(kind: str) -> bool:
            return messages_covered and _covered(snapshot, kind)

        delivery_covered = tracked("delivered")
        click_covered = tracked("clicked")
        open_covered = tracked("opened")
        cost_values = [
            message.sending_cost
            if message.sending_cost is not None
            else self.config.sending_cost_per_email
            for message in messages.values()
        ]
        sending_cost = (
            sum(cost_values, Decimal(0))
            if messages_covered and all(value is not None for value in cost_values)
            else None
        )
        if not messages and self.config.sending_cost_per_email is None:
            sending_cost = Decimal(0) if messages_covered else None
        management = (
            self.config.management_cost_per_week
            * Decimal(str((period.end - period.start).total_seconds() / (7 * 86400)))
            if self.config.management_cost_per_week is not None
            else None
        )
        contribution = attribution["contribution"]
        net_contribution = (
            Decimal(contribution) - sending_cost - management
            if contribution is not None and sending_cost is not None and management is not None
            else None
        )
        result: dict[str, Any] = {
            "currency": self.config.currency,
            "sent": sent if messages_covered else None,
            "accepted": len(by_kind["accepted"] | by_kind["sent"]) if tracked("accepted") else None,
            "delivered": delivered if delivery_covered else None,
            "delayed": len(by_kind["delayed"]) if tracked("delayed") else None,
            "failed": len(by_kind["failed"]) if tracked("failed") else None,
            "bounced": len(by_kind["bounced"]) if tracked("bounced") else None,
            "complained": len(by_kind["complained"]) if tracked("complained") else None,
            "unsubscribed": len(by_kind["unsubscribed"]) if tracked("unsubscribed") else None,
            "unique_recipients": len({message.customer_id for message in messages.values()})
            if messages_covered
            else None,
            "unique_clicks": len(by_kind["clicked"]) if click_covered else None,
            "unique_clicked_messages": len(by_kind["clicked"]) if click_covered else None,
            "unique_clickers": len({messages[mid].customer_id for mid in by_kind["clicked"]})
            if click_covered
            else None,
            "unique_observed_opens": len(by_kind["opened"]) if open_covered else None,
            "delivery_rate": _ratio(delivered, sent, delivery_covered and messages_covered),
            "click_rate": _ratio(
                len(clicked_delivered), delivered, click_covered and delivery_covered
            ),
            "observed_open_rate": _ratio(
                len(opened_delivered), delivered, open_covered and delivery_covered
            ),
            "click_to_observed_open_rate": _ratio(
                len(by_kind["clicked"] & by_kind["opened"]),
                len(by_kind["opened"]),
                click_covered and open_covered,
            ),
            "bounce_rate": _ratio(len(by_kind["bounced"]), sent, tracked("bounced")),
            "complaint_rate": _ratio(len(by_kind["complained"]), sent, tracked("complained")),
            "unsubscribe_rate": _ratio(
                len(by_kind["unsubscribed"] & by_kind["delivered"]),
                delivered,
                tracked("unsubscribed") and delivery_covered,
            ),
            "orders": len(orders) if orders_covered else None,
            "net_revenue": str(net_revenue) if orders_covered else None,
            "average_order_value": str(net_revenue / len(orders))
            if orders_covered and orders
            else None,
            "attributed_revenue": attribution["revenue"],
            "attributed_orders": attribution["orders"],
            "attribution_method": attribution["method"],
            "attributed_order_rate_per_sent": _ratio(
                attribution["orders"] or 0, sent, attribution["available"] and messages_covered
            ),
            "revenue_per_sent": str(Decimal(attribution["revenue"]) / sent)
            if attribution["revenue"] is not None and sent and messages_covered
            else None,
            "repeat_buyers": len(current_buyers & previous_buyers) if orders_covered else None,
            "purchasers": len(current_buyers) if orders_covered else None,
            "repeat_buyer_rate": _ratio(
                len(current_buyers & previous_buyers), len(current_buyers), orders_covered
            ),
            "existing_customer_revenue": str(
                sum(
                    (_net(order) for order in orders if order.customer_id in previous_buyers),
                    Decimal(0),
                )
            )
            if orders_covered
            else None,
            "sending_cost": str(sending_cost) if sending_cost is not None else None,
            "management_cost_allocated": str(management) if management is not None else None,
            "attributed_discount_expense": attribution["discount_expense"],
            "attributed_contribution": contribution,
            "net_attributed_contribution": str(net_contribution)
            if net_contribution is not None
            else None,
            "workflow_failed": sum(workflow.failed for workflow in snapshot.workflows)
            if snapshot.coverage.get("workflows", False)
            else None,
            "workflow_queued": sum(workflow.queued for workflow in snapshot.workflows)
            if snapshot.coverage.get("workflows", False)
            else None,
            "workflow_completed": sum(workflow.completed for workflow in snapshot.workflows)
            if snapshot.coverage.get("workflows", False)
            else None,
            "automated_engagement_events_excluded": automated_events,
            "mismatched_events_excluded": ignored_mismatches,
            "mean_seconds_to_first_observed_open": (
                sum(
                    (time - messages[mid].sent_at).total_seconds()
                    for mid, time in open_times.items()
                )
                / len(open_times)
                if open_times and open_covered
                else None
            ),
            "active_reading_seconds": None,
            "incremental_revenue": None,
            "predicted_lifetime_value": None,
            "sender_authentication_status": None,
        }
        return result


class RfmSegmentationService:
    """Transparent observed-history rules, not predictive churn or lifetime value."""

    def __init__(
        self,
        currency: str,
        at_risk_days: int = 60,
        loyal_orders: int = 3,
        high_value_threshold: Decimal = Decimal(500),
    ):
        self.currency = currency
        self.at_risk_days = at_risk_days
        self.loyal_orders = loyal_orders
        self.high_value_threshold = high_value_threshold

    def segment(self, snapshot: Snapshot, as_of: datetime) -> list[Segment]:
        if not snapshot.coverage.get("orders", False) or not snapshot.coverage.get(
            "customers", False
        ):
            return []
        histories: dict[str, list[Order]] = defaultdict(list)
        for order in _unique(snapshot.orders):
            if (
                _paid(order)
                and order.currency == self.currency
                and order.occurred_at < as_of
                and _net(order) > 0
            ):
                histories[order.customer_id].append(order)
        descriptions = {
            "prospects": "No paid order observed in the supplied history.",
            "new_customers": "Exactly one paid order observed, in the last 30 days.",
            "returning_customers": "At least two paid orders observed.",
            "loyal_customers": f"At least {self.loyal_orders} paid orders observed.",
            "high_value_customers": f"Observed net spend at least {self.high_value_threshold} {self.currency}.",
            "at_risk_customers": f"Last observed paid order at least {self.at_risk_days} days ago.",
            "discount_sensitive_customers": "Discounts used on at least half of two or more observed paid orders.",
        }
        groups: dict[str, list[str]] = {name: [] for name in descriptions}
        for customer in _unique(snapshot.customers):
            orders = histories.get(customer.id, [])
            if not orders:
                groups["prospects"].append(customer.id)
                continue
            recency = (as_of - max(order.occurred_at for order in orders)).days
            monetary = sum((_net(order) for order in orders), Decimal(0))
            if len(orders) == 1 and recency < 30:
                groups["new_customers"].append(customer.id)
            if len(orders) >= 2:
                groups["returning_customers"].append(customer.id)
                if sum(order.discount > 0 for order in orders) / len(orders) >= 0.5:
                    groups["discount_sensitive_customers"].append(customer.id)
            if len(orders) >= self.loyal_orders:
                groups["loyal_customers"].append(customer.id)
            if monetary >= self.high_value_threshold:
                groups["high_value_customers"].append(customer.id)
            if recency >= self.at_risk_days:
                groups["at_risk_customers"].append(customer.id)
        return [
            Segment(name=name, customer_ids=sorted(ids), description=descriptions[name])
            for name, ids in groups.items()
        ]


class ProductRecommendationService:
    """Rank only current purchasable catalog records, using observed category affinity."""

    def __init__(self, currency: str, limit: int = 3):
        self.currency = currency
        self.limit = limit

    def recommend(self, snapshot: Snapshot, as_of: datetime) -> dict[str, list[str]]:
        products = {product.id: product for product in _unique(snapshot.products)}
        available = {
            pid: product
            for pid, product in products.items()
            if product.available
            and product.inventory is not None
            and product.inventory > 0
            and product.currency == self.currency
            and urlsplit(product.url).scheme == "https"
            and bool(urlsplit(product.url).netloc)
        }
        purchased: dict[str, set[str]] = defaultdict(set)
        popularity: Counter[str] = Counter()
        for order in _unique(snapshot.orders):
            if (
                _paid(order)
                and _net(order) > 0
                and order.occurred_at < as_of
                and order.currency == self.currency
            ):
                purchased[order.customer_id].update(order.product_ids)
                popularity.update(set(order.product_ids))
        recommendations: dict[str, list[str]] = {}
        for customer in _unique(snapshot.customers):
            owned = purchased[customer.id]
            interests = {
                category
                for pid in owned
                if pid in products
                for category in products[pid].categories
            }
            candidates = [product for pid, product in available.items() if pid not in owned]
            candidates.sort(
                key=lambda product: (
                    -len(interests & set(product.categories)),
                    -popularity[product.id],
                    product.id,
                )
            )
            recommendations[customer.id] = [product.id for product in candidates[: self.limit]]
        return recommendations


class AnomalyDetector:
    """Configurable operational thresholds and comparable-period change signals."""

    def __init__(
        self,
        minimum_sends: int = 20,
        bounce_threshold: float = 0.05,
        complaint_threshold: float = 0.001,
    ):
        self.minimum_sends = minimum_sends
        self.bounce_threshold = bounce_threshold
        self.complaint_threshold = complaint_threshold

    def detect(
        self, current: dict[str, Any], previous: dict[str, Any], snapshot: Snapshot, period: Period
    ) -> list[Finding]:
        findings: list[Finding] = []
        if (current.get("sent") or 0) >= self.minimum_sends:
            for key, threshold in (
                ("bounce_rate", self.bounce_threshold),
                ("complaint_rate", self.complaint_threshold),
            ):
                value = current.get(key)
                if value is not None and value >= threshold:
                    findings.append(
                        Finding(
                            code=f"high_{key}",
                            severity="critical",
                            detail=f"{key} {value:.2%} exceeds configured threshold {threshold:.2%}.",
                            evidence=[f"metrics.{key}", "metrics.sent"],
                        )
                    )
        if (current.get("sent") or 0) >= self.minimum_sends and (
            previous.get("sent") or 0
        ) >= self.minimum_sends:
            before, after = previous.get("click_rate"), current.get("click_rate")
            if before is not None and after is not None and before > 0 and after < before * 0.7:
                findings.append(
                    Finding(
                        code="click_rate_decline",
                        severity="warning",
                        detail="Observed click rate declined by more than 30% relatively; cause is unproven.",
                        evidence=["metrics.click_rate", "previous_metrics.click_rate"],
                    )
                )
        if (current.get("workflow_failed") or 0) > 0:
            findings.append(
                Finding(
                    code="workflow_failures",
                    severity="warning",
                    detail="Source reports workflow failures; counts are snapshot state, not period increments.",
                    evidence=["metrics.workflow_failed"],
                )
            )
        for workflow in snapshot.workflows:
            if workflow.oldest_due_at and workflow.oldest_due_at < period.end - timedelta(hours=1):
                findings.append(
                    Finding(
                        code="overdue_queue",
                        severity="warning",
                        detail=f"Workflow {workflow.workflow_id} has work overdue by more than one hour.",
                        evidence=[f"workflows.{workflow.workflow_id}.oldest_due_at"],
                    )
                )
        for warning in snapshot.warnings:
            findings.append(Finding(code="source_warning", severity="warning", detail=warning))
        return findings


class MetricsPort(Protocol):
    def calculate(self, snapshot: Snapshot, period: Period) -> dict[str, Any]: ...


class SegmentationPort(Protocol):
    def segment(self, snapshot: Snapshot, as_of: datetime) -> list[Segment]: ...


class RecommendationPort(Protocol):
    def recommend(self, snapshot: Snapshot, as_of: datetime) -> dict[str, list[str]]: ...


class AnomalyPort(Protocol):
    def detect(
        self, current: dict[str, Any], previous: dict[str, Any], snapshot: Snapshot, period: Period
    ) -> list[Finding]: ...


class PremiumAnalysisService:
    """Composition root for replaceable pure intelligence components."""

    def __init__(
        self,
        config: TenantConfig,
        metrics: MetricsPort | None = None,
        segmentation: SegmentationPort | None = None,
        recommendations: RecommendationPort | None = None,
        anomalies: AnomalyPort | None = None,
    ):
        self.config = config
        self.metrics = metrics or MetricCalculator(config)
        self.segmentation = segmentation or RfmSegmentationService(config.currency)
        self.recommendation_service = recommendations or ProductRecommendationService(
            config.currency
        )
        self.anomalies = anomalies or AnomalyDetector()

    def analyze(self, snapshot: Snapshot, period: Period) -> Analysis:
        if snapshot.tenant_id != self.config.id:
            raise ValueError("Snapshot tenant does not match the configured tenant")
        current = self.metrics.calculate(snapshot, period)
        previous_period = Period(start=period.start - (period.end - period.start), end=period.start)
        previous = self.metrics.calculate(snapshot, previous_period)
        changes: dict[str, Any] = {}
        for key, value in current.items():
            before = previous.get(key)
            if value is None or before is None or isinstance(value, bool):
                continue
            try:
                after_number, before_number = Decimal(str(value)), Decimal(str(before))
            except InvalidOperation:
                after_number = before_number = None
            if after_number is None or before_number is None:
                continue
            changes[key] = {
                "absolute": str(after_number - before_number),
                "relative": float((after_number - before_number) / abs(before_number))
                if before_number
                else None,
            }
        attributed = AttributionService(
            self.config.currency, self.config.attribution_days
        ).attribute(snapshot, period)
        campaign_ids = sorted(
            {
                message.campaign_id
                for message in snapshot.messages
                if period.start <= message.sent_at < period.end
            }
            | {
                event.campaign_id
                for event in snapshot.events
                if event.campaign_id and period.start <= event.occurred_at < period.end
            }
            | set(attributed["campaign_revenue"])
        )
        campaigns: dict[str, Any] = {}
        for campaign_id in campaign_ids:
            campaign_snapshot = snapshot.model_copy(
                update={
                    "messages": [
                        message
                        for message in snapshot.messages
                        if message.campaign_id == campaign_id
                    ],
                }
            )
            campaign = self.metrics.calculate(campaign_snapshot, period)
            campaign["attributed_revenue"] = (
                attributed["campaign_revenue"].get(campaign_id, "0")
                if attributed["available"]
                else None
            )
            campaign["attributed_orders"] = (
                attributed["campaign_orders"].get(campaign_id, 0)
                if attributed["available"]
                else None
            )
            campaign["attributed_order_rate_per_sent"] = _ratio(
                campaign["attributed_orders"] or 0,
                campaign["sent"] or 0,
                campaign["attributed_orders"] is not None and campaign["sent"] is not None,
            )
            campaign["revenue_per_sent"] = (
                str(Decimal(campaign["attributed_revenue"]) / campaign["sent"])
                if campaign["attributed_revenue"] is not None and campaign["sent"]
                else None
            )
            # Store-wide order/retention/margin totals must not appear as if each
            # campaign generated them. Send activity and attributed results only.
            store_keys = {
                "orders",
                "net_revenue",
                "average_order_value",
                "repeat_buyers",
                "purchasers",
                "repeat_buyer_rate",
                "existing_customer_revenue",
                "management_cost_allocated",
                "workflow_failed",
                "workflow_queued",
                "workflow_completed",
                "attributed_contribution",
                "net_attributed_contribution",
                "attributed_discount_expense",
                "predicted_lifetime_value",
                "active_reading_seconds",
                "sender_authentication_status",
            }
            campaigns[campaign_id] = {
                key: value for key, value in campaign.items() if key not in store_keys
            }
        limitations = [
            "Rates use marketing messages sent in [start, end) and matching events before end; recent cohorts have less observation time.",
            "Unique clicks and opens count messages, not total events; known automation/privacy-prefetch events are excluded, but remaining events are not proof of human attention.",
            "Click rate uses clicked delivered messages / delivered messages; bounce and complaint rates use sent messages.",
            "Attributed revenue is last observed click attribution within the configured window, not causal or incremental revenue.",
            "Attribution orders occur in the report period and can follow messages from an earlier period; attributed_orders / sent is not a send-cohort conversion rate.",
            "RFM and repeat-purchase calculations describe supplied history; limited history does not establish lifetime value or predicted churn.",
            "Workflow counts are current source state; they are not period totals. Reading duration, sender reputation and authentication remain unknown without dedicated evidence.",
            "Order totals are assumed already discounted; discounts are reported separately, not subtracted twice. Contribution must be supplied net of discounts; refunded contribution is unknown.",
        ]
        for key in ("messages", "events", "orders", "customers", "products"):
            if not snapshot.coverage.get(key, False):
                limitations.append(
                    f"Source coverage for {key} is unavailable or incomplete; dependent metrics may be unknown."
                )
        currencies = sorted(
            {order.currency for order in snapshot.orders if order.currency != self.config.currency}
        )
        if currencies:
            limitations.append(
                f"Orders in other currencies excluded; no FX conversion: {', '.join(currencies)}."
            )
        return Analysis(
            tenant_id=self.config.id,
            period=period,
            metrics=current,
            previous_metrics=previous,
            changes=changes,
            campaigns=campaigns,
            segments=self.segmentation.segment(snapshot, period.end),
            recommendations=self.recommendation_service.recommend(snapshot, period.end),
            findings=self.anomalies.detect(current, previous, snapshot, period),
            limitations=limitations,
        )
