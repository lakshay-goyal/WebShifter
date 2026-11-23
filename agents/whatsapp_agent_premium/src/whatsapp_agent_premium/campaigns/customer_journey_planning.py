"""Customer journey planning."""

from __future__ import annotations

from datetime import datetime, timedelta
from decimal import Decimal, InvalidOperation
from hashlib import sha256
from typing import ClassVar, Protocol

from whatsapp_agent_premium.data_models.collected_client_data import CollectedClientData
from whatsapp_agent_premium.data_models.commerce_records import CustomerContact


class CustomerJourneyProposalStrategy(Protocol):
    def propose_customer_journey_campaigns(
        self, snapshot: CollectedClientData, now: datetime, eligible: dict[str, CustomerContact]
    ) -> list[dict]: ...


class EventBasedCustomerJourneyStrategy:
    """Map explicitly observed lifecycle events onto reviewable campaign objectives."""

    objectives: ClassVar[dict[str, str]] = {
        "checkout.abandoned": "checkout_recovery",
        "cart.abandoned": "cart_recovery",
        "browse.abandoned": "browse_recovery",
        "order.delivered": "post_purchase",
        "replenishment.due": "replenishment",
        "back_in_stock.requested": "back_in_stock",
        "price_drop.requested": "price_drop",
        "birthday.due": "birthday",
        "anniversary.due": "anniversary",
        "loyalty.milestone": "loyalty",
        "vip.invitation_due": "vip",
        "survey.due": "survey",
        "review.due": "review_request",
        "education.due": "product_education",
        "quote.followup_due": "b2b_quote_followup",
        "wholesale.reorder_due": "b2b_reorder",
        "waitlist.launch": "product_launch",
        "referral.followup_due": "referral",
        "campaign.scheduled": "seasonal_campaign",
        "subscription.reminder_due": "subscription_reminder",
    }

    def propose_customer_journey_campaigns(
        self, snapshot: CollectedClientData, now: datetime, eligible: dict[str, CustomerContact]
    ) -> list[dict]:
        """Return evidence-backed lifecycle campaign ideas; proposals do not approve or send themselves."""
        products = {p.id: p for p in snapshot.products}
        events = {event.id: event for event in snapshot.events}.values()
        completed = {
            e.checkout_token
            for e in events
            if e.occurred_at <= now
            and e.kind in {"checkout.completed", "order.created", "order.paid"}
            and e.checkout_token
        }
        completed |= {
            o.checkout_token
            for o in snapshot.orders
            if o.created_at <= now
            and o.status not in {"cancelled", "voided", "pending"}
            and o.checkout_token
        }
        by_customer = {
            c.customer_id: c.id for c in eligible.values() if c.identity_verified and c.customer_id
        }
        briefs = []
        for event in events:
            objective = self.objectives.get(event.kind)
            contact_id = event.contact_id or by_customer.get(event.customer_id)
            if not objective or contact_id not in eligible or event.occurred_at > now:
                continue
            if now - event.occurred_at > timedelta(days=7):
                continue
            if event.kind in {"checkout.abandoned", "cart.abandoned"}:
                if now - event.occurred_at < timedelta(hours=1):
                    continue
                if not event.checkout_token or event.checkout_token in completed:
                    continue
            if event.kind == "browse.abandoned" and not eligible[contact_id].identity_verified:
                continue
            if event.product_ids and any(
                pid not in products or not products[pid].available for pid in event.product_ids
            ):
                continue
            if (
                event.kind
                in {"back_in_stock.requested", "price_drop.requested", "replenishment.due"}
                and not event.product_ids
            ):
                continue
            if event.kind == "price_drop.requested":
                try:
                    previous = Decimal(str(event.data["previous_price"]))
                    if not previous.is_finite() or not all(
                        products[p].price < previous for p in event.product_ids
                    ):
                        continue
                except (KeyError, InvalidOperation):
                    continue
            if (
                event.kind == "campaign.scheduled"
                and event.data.get("business_approved") is not True
            ):
                continue
            briefs.append(
                self._brief(
                    snapshot.tenant_id,
                    event.id,
                    objective,
                    contact_id,
                    event.product_ids,
                    event.checkout_token,
                    now,
                )
            )
        return briefs

    @staticmethod
    def _brief(tenant_id, evidence_id, objective, contact_id, product_ids, checkout_token, now):
        digest = sha256(f"{tenant_id}:{objective}:{evidence_id}:{contact_id}".encode()).hexdigest()[
            :24
        ]
        return {
            "id": f"brief-{digest}",
            "tenant_id": tenant_id,
            "objective": objective,
            "contact_ids": [contact_id],
            "product_ids": product_ids,
            "checkout_token": checkout_token,
            "evidence": [f"event:{evidence_id}"],
            "scheduled_at": now.isoformat(),
            "expires_at": (now + timedelta(days=3)).isoformat(),
            "requires_approval": True,
            "next_step": "Choose a matching approved template, verified parameters and an explicit cost ceiling; review before queueing.",
        }


class InactiveCustomerWinBackStrategy:
    """Observed recency creates a hypothesis, never a predictive churn claim."""

    def __init__(self, inactive_days: int = 90):
        self.inactive_days = inactive_days

    def propose_customer_journey_campaigns(
        self, snapshot: CollectedClientData, now: datetime, eligible: dict[str, CustomerContact]
    ) -> list[dict]:
        """Return evidence-backed lifecycle campaign ideas; proposals do not approve or send themselves."""
        briefs = []
        for contact in eligible.values():
            if not contact.identity_verified or not contact.customer_id:
                continue
            orders = [
                o
                for o in snapshot.orders
                if o.customer_id == contact.customer_id
                and o.created_at <= now
                and o.status not in {"cancelled", "voided", "pending"}
            ]
            if not orders:
                continue
            latest = max(orders, key=lambda o: o.created_at)
            if (now - latest.created_at).days < self.inactive_days:
                continue
            brief = EventBasedCustomerJourneyStrategy._brief(
                snapshot.tenant_id, f"last-order:{latest.id}", "win_back", contact.id, [], None, now
            )
            brief["evidence"] = [
                f"order:{latest.id}",
                f"observed_recency_days={(now - latest.created_at).days}",
            ]
            briefs.append(brief)
        return briefs


class CustomerJourneyCampaignPlanner:
    """Inject additional strategies without changing campaign or send orchestration."""

    def __init__(self, strategies: list[CustomerJourneyProposalStrategy] | None = None):
        self.strategies = (
            strategies
            if strategies is not None
            else [EventBasedCustomerJourneyStrategy(), InactiveCustomerWinBackStrategy()]
        )

    def propose_customer_journey_campaigns(
        self, snapshot: CollectedClientData, now: datetime
    ) -> list[dict]:
        """Return evidence-backed lifecycle campaign ideas; proposals do not approve or send themselves."""
        if now.tzinfo is None:
            raise ValueError("Journey planning requires an aware time")
        eligible = {
            c.id: c
            for c in snapshot.contacts
            if c.marketing_consent == "granted"
            and c.consent_evidence
            and c.consent_at
            and c.consent_at <= now
            and not c.human_active
        }
        briefs = [
            brief
            for strategy in self.strategies
            for brief in strategy.propose_customer_journey_campaigns(snapshot, now, eligible)
        ]
        return list({brief["id"]: brief for brief in briefs}.values())
