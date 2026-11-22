"""Performance metric calculations."""

from __future__ import annotations

from collections import Counter, defaultdict
from datetime import datetime, timedelta
from decimal import Decimal
from typing import Any

from whatsapp_agent_premium.data_models.collected_client_data import CollectedClientData
from whatsapp_agent_premium.data_models.conversation_records import ConversationMessage
from whatsapp_agent_premium.data_models.performance_report_records import (
    PerformanceAnalysis,
    PerformanceImprovementRecommendation,
)
from whatsapp_agent_premium.data_models.time_windows import TimeWindow


def _deduplicate_records_by_id(records):
    """A repeated export/callback must never increase event counts."""
    return list({record.id: record for record in records}.values())


def _calculate_rate_or_unknown(numerator: int, denominator: int) -> float | None:
    return round(numerator / denominator, 6) if denominator else None


def _serialize_currency_totals(values: dict[str, Decimal]) -> dict[str, str]:
    return {currency: str(amount) for currency, amount in sorted(values.items())}


class WhatsAppPerformanceMetricsCalculator:
    """Calculate observed cohorts; never substitute modeled engagement for data."""

    def __init__(self, failure_alert_rate: float = 0.05, opt_out_alert_rate: float = 0.02):
        self.failure_alert_rate = failure_alert_rate
        self.opt_out_alert_rate = opt_out_alert_rate

    def calculate_performance_metrics(
        self, snapshot: CollectedClientData, window: TimeWindow
    ) -> PerformanceAnalysis:
        """Calculate evidence-backed metrics and preserve unknown values when telemetry is unavailable."""
        metrics: dict[str, Any] = {}
        caveats = [
            "Rates describe outbound messages created in the report window and retained observed outcomes.",
            "No observed read or reply does not prove that a person ignored a message.",
            "Campaign-tagged revenue is observational attribution, not causal incremental revenue.",
            "Unknown data and zero denominators produce null rates; currency totals are never mixed.",
        ]
        messages = self._calculate_message_engagement_metrics(snapshot, window)
        metrics.update(messages)
        metrics.update(self._calculate_purchase_and_revenue_metrics(snapshot, window))
        metrics["revenue_per_delivered_message_by_currency"] = (
            self._calculate_revenue_per_delivered_campaign_message(snapshot, window, metrics)
        )
        metrics.update(self._calculate_conversation_and_support_metrics(snapshot, window))
        segments, retention = self._calculate_customer_segments_and_retention(snapshot, window.end)
        metrics.update(retention)
        alerts = []
        if (messages["failure_rate"] or 0) >= self.failure_alert_rate:
            alerts.append("Observed submission/delivery failure rate exceeds the review threshold.")
        if (messages["opt_out_rate"] or 0) >= self.opt_out_alert_rate:
            alerts.append(
                "Observed opt-out rate exceeds the review threshold; review audience and frequency."
            )
        if metrics["handoff_pending"]:
            alerts.append("Human handoff requests are waiting for an observed acceptance.")
        if metrics["fatigued_contacts"]:
            alerts.append(
                "Some contacts received more than two observed marketing messages in seven days."
            )
        if not snapshot.capabilities.get("orders") and not snapshot.orders:
            caveats.append(
                "Order telemetry is unavailable; missing orders are not evidence of zero revenue."
            )
        for capability in ("delivery", "read", "reply", "click", "opt_out"):
            if not snapshot.capabilities.get(capability):
                caveats.append(f"{capability} telemetry coverage is not declared complete.")
        recommendations = []
        if alerts:
            recommendations.append(
                PerformanceImprovementRecommendation(
                    title="Review observed exceptions before expanding outreach",
                    evidence=[
                        f"attempted={metrics['attempted']}",
                        f"failed={metrics['failed']}",
                        f"handoff_pending={metrics['handoff_pending']}",
                    ],
                    action="Inspect failures and pending handoffs, then propose a bounded campaign change.",
                    metric="failure_rate",
                    success_rule="Reduce failures in the next complete comparison cohort.",
                )
            )
        return PerformanceAnalysis(
            metrics=metrics,
            segments=segments,
            alerts=alerts,
            caveats=caveats,
            recommendations=recommendations,
        )

    @staticmethod
    def _calculate_message_engagement_metrics(
        snapshot: CollectedClientData, window: TimeWindow
    ) -> dict:
        statuses = {"submitted", "sent", "delivered", "read", "failed", "rejected", "uncertain"}
        # Prefer the strongest state when a merged export contains repeated message IDs.
        rank = {"read": 5, "delivered": 4, "failed": 3, "sent": 2, "submitted": 1}
        merged: dict[str, ConversationMessage] = {}
        for message in snapshot.messages:
            previous = merged.get(message.id)
            if previous is None or rank.get(message.status, 0) >= rank.get(previous.status, 0):
                merged[message.id] = message
        cohort = [
            m
            for m in merged.values()
            if m.direction == "outbound"
            and window.contains_timestamp(m.occurred_at)
            and m.status in statuses
        ]
        delivered = [
            m for m in cohort if m.delivered_at or m.read_at or m.status in {"delivered", "read"}
        ]
        failed = [m for m in cohort if m.status in {"failed", "rejected"}]
        known = snapshot.capabilities

        def observed(capability, values):
            # Positive observations prove a numerator, never coverage for all missing events.
            if known.get(capability) is False:
                return None
            return len(values) if known.get(capability) or values else None

        reads = observed("read", [m for m in delivered if m.read_at or m.status == "read"])
        replies = observed("reply", [m for m in delivered if m.replied_at])
        clicks = observed("click", [m for m in delivered if m.clicked_at])
        delivery_count = observed("delivery", delivered)
        delivered_contacts = {m.contact_id for m in delivered}
        opt_out_contacts = {
            e.contact_id
            for e in _deduplicate_records_by_id(snapshot.events)
            if e.kind
            in {"customer.opted_out", "contact.opted_out", "consent.revoked", "marketing.opted_out"}
            and window.contains_timestamp(e.occurred_at)
            and e.contact_id in delivered_contacts
        }
        optouts = observed("opt_out", list(opt_out_contacts))
        costs: dict[str, Decimal] = defaultdict(Decimal)
        for message in cohort:
            if message.cost is not None and message.currency:
                costs[message.currency] += message.cost
        counts = Counter(
            m.contact_id
            for m in merged.values()
            if m.direction == "outbound"
            and m.campaign_id
            and window.end - timedelta(days=7) <= m.occurred_at < window.end
            and m.status in {"submitted", "sent", "delivered", "read", "uncertain"}
        )
        return {
            "attempted": len(cohort),
            "delivered": delivery_count,
            "read": reads,
            "replied": replies,
            "clicked": clicks,
            "failed": len(failed),
            "uncertain": sum(m.status == "uncertain" for m in cohort),
            "delivery_rate": _calculate_rate_or_unknown(delivery_count, len(cohort))
            if delivery_count is not None
            else None,
            "read_rate": _calculate_rate_or_unknown(reads, len(delivered))
            if reads is not None
            else None,
            "reply_rate": _calculate_rate_or_unknown(replies, len(delivered))
            if replies is not None
            else None,
            "click_rate": _calculate_rate_or_unknown(clicks, len(delivered))
            if clicks is not None
            else None,
            "failure_rate": _calculate_rate_or_unknown(len(failed), len(cohort)),
            "unique_delivered_contacts": len(delivered_contacts),
            "opt_out_contacts": optouts,
            "opt_out_rate": _calculate_rate_or_unknown(optouts, len(delivered_contacts))
            if optouts is not None
            else None,
            "observed_message_cost_by_currency": _serialize_currency_totals(costs),
            "cost_coverage": _calculate_rate_or_unknown(
                sum(m.cost is not None and bool(m.currency) for m in cohort), len(cohort)
            ),
            "fatigued_contacts": sum(count > 2 for count in counts.values()),
            "campaigns": dict(Counter(m.campaign_id for m in cohort if m.campaign_id)),
        }

    @staticmethod
    def _calculate_revenue_per_delivered_campaign_message(
        snapshot: CollectedClientData, window: TimeWindow, metrics: dict
    ) -> dict | None:
        attributed = metrics["attributed_revenue_by_currency"]
        if attributed is None or snapshot.capabilities.get("delivery") is False:
            return None
        result = {}
        for currency, amount in attributed.items():
            campaigns = {
                campaign_id
                for campaign_id, revenues in metrics["campaign_revenue_by_currency"].items()
                if currency in revenues
            }
            delivered_ids = {
                message.id
                for message in snapshot.messages
                if message.direction == "outbound"
                and window.contains_timestamp(message.occurred_at)
                and message.campaign_id in campaigns
                and (
                    message.delivered_at
                    or message.read_at
                    or message.status in {"delivered", "read"}
                )
            }
            result[currency] = str(Decimal(amount) / len(delivered_ids)) if delivered_ids else None
        return result

    @staticmethod
    def _calculate_purchase_and_revenue_metrics(
        snapshot: CollectedClientData, window: TimeWindow
    ) -> dict:
        orders = [
            o
            for o in _deduplicate_records_by_id(snapshot.orders)
            if window.contains_timestamp(o.created_at)
            and o.status not in {"cancelled", "voided", "pending"}
        ]
        revenue: dict[str, Decimal] = defaultdict(Decimal)
        attributed: dict[str, Decimal] = defaultdict(Decimal)
        campaign_revenue: dict[str, dict[str, Decimal]] = defaultdict(lambda: defaultdict(Decimal))
        for order in orders:
            net = max(Decimal(0), order.total - order.refunded)
            revenue[order.currency] += net
            if order.campaign_id:
                attributed[order.currency] += net
                campaign_revenue[order.campaign_id][order.currency] += net
        order_coverage = snapshot.capabilities.get("orders") is True or bool(orders)
        eligible = {
            e.contact_id
            for e in _deduplicate_records_by_id(snapshot.events)
            if e.kind == "campaign.recipient_eligible"
            and window.contains_timestamp(e.occurred_at)
            and e.contact_id
        }
        linked_customers = {
            c.customer_id: c.id
            for c in snapshot.contacts
            if c.identity_verified and c.customer_id and c.id in eligible
        }
        converted = {
            linked_customers[o.customer_id]
            for o in orders
            if o.campaign_id and o.customer_id in linked_customers
        }
        return {
            "orders": len(orders) if order_coverage else None,
            "net_revenue_by_currency": _serialize_currency_totals(revenue)
            if order_coverage
            else None,
            "attributed_revenue_by_currency": _serialize_currency_totals(attributed)
            if order_coverage
            else None,
            "campaign_revenue_by_currency": {
                k: _serialize_currency_totals(v) for k, v in campaign_revenue.items()
            },
            "eligible_recipients": len(eligible) if eligible else None,
            "conversion_rate": _calculate_rate_or_unknown(len(converted), len(eligible))
            if eligible and order_coverage
            else None,
            "attribution_method": "source campaign tags; observational; source owns the attribution window",
            "incremental_revenue": None,
            "incremental_profit": None,
            "roi": None,
        }

    @staticmethod
    def _calculate_conversation_and_support_metrics(
        snapshot: CollectedClientData, window: TimeWindow
    ) -> dict:
        interactions = [
            i
            for i in _deduplicate_records_by_id(snapshot.interactions)
            if window.contains_timestamp(i.occurred_at)
        ]
        events = [
            e
            for e in _deduplicate_records_by_id(snapshot.events)
            if window.contains_timestamp(e.occurred_at)
        ]
        paths = Counter(
            f"{i.from_node} -> {i.to_node}"
            for i in interactions
            if i.accepted is True and i.from_node and i.to_node
        )
        versions = Counter(
            f"{i.workflow_version or 'unknown'}:{i.from_node} -> {i.to_node}"
            for i in interactions
            if i.accepted is True and i.from_node and i.to_node
        )
        requests = {
            i.contact_id for i in interactions if i.kind in {"handoff_requested", "human.requested"}
        }
        accepted = {
            i.contact_id for i in interactions if i.kind in {"handoff_accepted", "human.accepted"}
        }
        requests |= {e.contact_id for e in events if e.kind == "handoff.requested" and e.contact_id}
        accepted |= {e.contact_id for e in events if e.kind == "handoff.accepted" and e.contact_id}
        ai_cases = [
            e
            for e in events
            if e.kind == "ai.case_evaluated" and isinstance(e.data.get("correct"), bool)
        ]
        csat = [
            e.data["score"]
            for e in events
            if e.kind == "survey.csat"
            and isinstance(e.data.get("score"), (int, float))
            and 1 <= e.data["score"] <= 5
        ]
        nps = [
            e.data["score"]
            for e in events
            if e.kind == "survey.nps"
            and isinstance(e.data.get("score"), (int, float))
            and 0 <= e.data["score"] <= 10
        ]
        topics = Counter(
            str(e.data["topic"])[:80]
            for e in events
            if e.kind == "feedback.classified" and isinstance(e.data.get("topic"), str)
        )
        return {
            "paths": dict(paths),
            "paths_by_workflow_version": dict(versions),
            "accepted_choices": sum(i.accepted is True for i in interactions),
            "invalid_choices": sum(i.accepted is False for i in interactions),
            "handoff_required": len(requests),
            "handoff_accepted": len(requests & accepted),
            "handoff_pending": len(requests - accepted),
            "handoff_success_rate": _calculate_rate_or_unknown(
                len(requests & accepted), len(requests)
            ),
            "ai_resolution_rate": _calculate_rate_or_unknown(
                sum(e.data["correct"] for e in ai_cases), len(ai_cases)
            ),
            "ai_evaluated_cases": len(ai_cases),
            "csat_mean": round(sum(csat) / len(csat), 3) if csat else None,
            "nps": round(100 * (sum(s >= 9 for s in nps) - sum(s <= 6 for s in nps)) / len(nps), 3)
            if nps
            else None,
            "feedback_topics": dict(topics),
            "dropoff_rate": None,
        }

    @staticmethod
    def _calculate_customer_segments_and_retention(
        snapshot: CollectedClientData, as_of: datetime
    ) -> tuple[dict, dict]:
        purchases = defaultdict(list)
        for order in _deduplicate_records_by_id(snapshot.orders):
            if order.created_at < as_of and order.status not in {"cancelled", "voided", "pending"}:
                purchases[order.customer_id].append(order)
        currency_totals = defaultdict(lambda: defaultdict(Decimal))
        for customer_id, orders in purchases.items():
            for order in orders:
                currency_totals[order.currency][customer_id] += max(
                    Decimal(0), order.total - order.refunded
                )
        high_value_thresholds = {}
        for currency, totals in currency_totals.items():
            positive = sorted(total for total in totals.values() if total > 0)
            if positive:
                high_value_thresholds[currency] = positive[max(0, (len(positive) * 3) // 4)]
        segments = defaultdict(list)
        for contact in _deduplicate_records_by_id(snapshot.contacts):
            if not contact.identity_verified or not contact.customer_id:
                segments["unlinked"].append(contact.id)
                continue
            orders = purchases.get(contact.customer_id, [])
            if not orders:
                segments["prospect"].append(contact.id)
                continue
            recency = (as_of - max(o.created_at for o in orders)).days
            segments["returning" if len(orders) > 1 else "first_time"].append(contact.id)
            if len(orders) >= 3:
                segments["loyal"].append(contact.id)
            if recency >= 90:
                segments["at_risk"].append(contact.id)
            if recency <= 30:
                segments["recent"].append(contact.id)
                # High value is ranked within each currency, never compared across currencies.
            for currency in {o.currency for o in orders}:
                if (
                    currency in high_value_thresholds
                    and currency_totals[currency][contact.customer_id]
                    >= high_value_thresholds[currency]
                ):
                    segments[f"high_value_{currency}"].append(contact.id)
        known_customers = len(purchases)
        return dict(segments), {
            "observed_purchasing_customers": known_customers,
            "repeat_customer_rate": _calculate_rate_or_unknown(
                sum(len(v) > 1 for v in purchases.values()), known_customers
            ),
            "retention_method": "repeat purchases in supplied history; no predictive lifetime value or churn model",
        }
