"""Deterministic approval and send-time protections, independent of any LLM."""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from .domain import CampaignDraft, Customer, Snapshot, TenantConfig
from .ports import CampaignRepository, RecordRepository


@dataclass(frozen=True)
class PolicyDecision:
    allowed: bool
    reason: str
    retry_at: datetime | None = None


class ApprovalService:
    def __init__(self, repository: RecordRepository, config: TenantConfig):
        self.repository = repository
        self.config = config

    def digest(self, draft: CampaignDraft) -> str:
        payload = draft.model_dump(mode="json", exclude={"status"})
        # Approval includes the delivery identity, links, policy, branding and model config.
        payload["configuration"] = self.config.model_dump(mode="json")
        return hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()

    def approve(self, draft: CampaignDraft, actor: str, now: datetime) -> str:
        if draft.tenant_id != self.config.id or draft.status == "cancelled":
            raise ValueError("cannot approve this draft")
        if not actor.strip() or now >= draft.expires_at:
            raise ValueError("approval requires an actor and an unexpired draft")
        digest = self.digest(draft)
        self.repository.put(
            self.config.id,
            "approval",
            draft.id,
            {"digest": digest, "actor": actor, "approved_at": now.isoformat()},
        )
        draft.status = "approved"
        self.repository.put(self.config.id, "draft", draft.id, draft.model_dump(mode="json"))
        self.repository.audit(
            self.config.id,
            "campaign.approved",
            {"draft_id": draft.id, "digest": digest, "actor": actor},
        )
        return digest

    def is_approved(self, draft: CampaignDraft) -> bool:
        stored = self.repository.get(self.config.id, "approval", draft.id)
        return bool(
            draft.status in {"approved", "queued"}
            and stored
            and stored["digest"] == self.digest(draft)
        )


class SendPolicy:
    def __init__(
        self, repository: CampaignRepository, config: TenantConfig, approvals: ApprovalService
    ):
        self.repository = repository
        self.config = config
        self.approvals = approvals

    def check(
        self, draft: CampaignDraft, customer: Customer, snapshot: Snapshot, now: datetime
    ) -> PolicyDecision:
        if snapshot.tenant_id != self.config.id or draft.tenant_id != self.config.id:
            return PolicyDecision(False, "tenant mismatch")
        if self.repository.get(self.config.id, "tenant_erased", "active"):
            return PolicyDecision(False, "tenant erased")
        state = self.repository.get(self.config.id, "integration_state", "active") or {}
        if state.get("paused"):
            return PolicyDecision(False, "premium integration paused")
        if draft.status == "cancelled" or not self.approvals.is_approved(draft):
            return PolicyDecision(False, "approval missing or content/configuration changed")
        if now >= draft.expires_at:
            return PolicyDecision(False, "campaign expired")
        if now < draft.scheduled_at:
            return PolicyDecision(False, "campaign not due", draft.scheduled_at)
        if now - snapshot.collected_at > timedelta(hours=self.config.freshness_hours):
            return PolicyDecision(False, "source snapshot is stale")
        if snapshot.collected_at > now + timedelta(minutes=5):
            return PolicyDecision(False, "source timestamp is in the future")
        if not snapshot.coverage.get("customers", False):
            return PolicyDecision(False, "current customer and consent coverage unavailable")
        if not snapshot.coverage.get("messages", False):
            return PolicyDecision(
                False, "complete marketing send ledger unavailable for frequency caps"
            )
        if customer.id not in draft.customer_ids or not customer.email:
            return PolicyDecision(False, "recipient missing from approved audience")
        if customer.marketing_consent is not True:
            return PolicyDecision(False, "marketing consent not explicitly granted")
        if customer.suppressed or self.repository.get(self.config.id, "suppression", customer.id):
            return PolicyDecision(False, "recipient suppressed")
        matching_ids = {
            item.id
            for item in snapshot.customers
            if item.email and item.email.strip().casefold() == customer.email.strip().casefold()
        }
        if any(
            self.repository.get(self.config.id, "suppression", identifier)
            for identifier in matching_ids
        ):
            return PolicyDecision(False, "mailbox suppressed under another customer identity")
        if any(
            item["customer_id"] in matching_ids and item["status"] == "uncertain"
            for item in self.repository.outbox(self.config.id)
        ):
            return PolicyDecision(False, "mailbox has an unresolved provider submission")
        adverse = [
            event
            for event in snapshot.events
            if event.customer_id == customer.id
            and event.kind in {"unsubscribed", "complained", "bounced"}
            and event.occurred_at <= now
        ]
        if adverse:
            return PolicyDecision(False, "adverse delivery or consent event requires review")
        if draft.brief.kind in {"replenishment", "b2b_reorder"} and any(
            order.customer_id == customer.id
            and draft.created_at <= order.occurred_at <= now
            and set(order.product_ids) & set(draft.brief.product_ids)
            and order.status in {"paid", "completed", "processing"}
            for order in snapshot.orders
        ):
            return PolicyDecision(False, "new purchase cancelled reorder reminder")
        if draft.brief.kind in {"price_drop", "back_in_stock"}:
            kind = "price.dropped" if draft.brief.kind == "price_drop" else "back_in_stock"
            notifications = [
                event
                for event in snapshot.events
                if event.customer_id == customer.id
                and event.kind == kind
                and event.properties.get("requested_notification") is True
                and str(event.properties.get("product_id")) in draft.brief.product_ids
                and now - timedelta(days=7) <= event.occurred_at <= now
            ]
            if not notifications:
                return PolicyDecision(False, "current notification request evidence unavailable")
            if draft.brief.kind == "price_drop":
                from decimal import Decimal, InvalidOperation

                products = {product.id: product for product in snapshot.products}
                try:
                    if not any(
                        str(event.properties.get("product_id")) in products
                        and Decimal(str(event.properties["current_price"]))
                        == products[str(event.properties["product_id"])].price
                        for event in notifications
                    ):
                        return PolicyDecision(False, "price changed since notification event")
                except (InvalidOperation, KeyError):
                    return PolicyDecision(False, "price evidence invalid")
        if draft.brief.kind in {
            "cart_recovery",
            "checkout_recovery",
            "browse_recovery",
            "abandoned_cart",
            "abandoned_checkout",
        }:
            trigger_kinds = {
                "cart_recovery": "cart.abandoned",
                "abandoned_cart": "cart.abandoned",
                "checkout_recovery": "checkout.abandoned",
                "abandoned_checkout": "checkout.abandoned",
                "browse_recovery": "viewed",
            }
            triggers = [
                event
                for event in snapshot.events
                if event.customer_id == customer.id
                and event.kind == trigger_kinds[draft.brief.kind]
                and now - timedelta(days=7) <= event.occurred_at <= draft.created_at
            ]
            if not triggers or not snapshot.coverage.get("orders", False):
                return PolicyDecision(
                    False, "verified recovery trigger or order coverage unavailable"
                )
            triggered_at = max(event.occurred_at for event in triggers)
            if any(
                order.customer_id == customer.id
                and triggered_at <= order.occurred_at <= now
                and order.status in {"paid", "completed", "processing"}
                for order in snapshot.orders
            ):
                return PolicyDecision(False, "purchase cancelled recovery campaign")
            if any(
                event.customer_id == customer.id
                and event.kind == "checkout.recovered"
                and triggered_at <= event.occurred_at <= now
                for event in snapshot.events
            ):
                return PolicyDecision(False, "checkout already recovered")
        local = now.astimezone(ZoneInfo(self.config.timezone))
        start, end = self.config.quiet_start, self.config.quiet_end
        quiet = (
            (start <= local.hour < end)
            if start < end
            else (local.hour >= start or local.hour < end)
            if start != end
            else False
        )
        if quiet:
            resume = local.replace(hour=end, minute=0, second=0, microsecond=0)
            if resume <= local:
                resume += timedelta(days=1)
            return PolicyDecision(False, "quiet hours", resume)
        messages = [
            message
            for message in snapshot.messages
            if message.customer_id in matching_ids
            and message.category == "marketing"
            and message.sent_at <= now
        ]
        daily = sorted(
            message.sent_at for message in messages if message.sent_at > now - timedelta(days=1)
        )
        weekly = sorted(
            message.sent_at for message in messages if message.sent_at > now - timedelta(days=7)
        )
        if len(daily) >= self.config.daily_cap:
            return PolicyDecision(
                False,
                "daily frequency cap",
                daily[-self.config.daily_cap] + timedelta(days=1, seconds=1),
            )
        if len(weekly) >= self.config.weekly_cap:
            return PolicyDecision(
                False,
                "weekly frequency cap",
                weekly[-self.config.weekly_cap] + timedelta(days=7, seconds=1),
            )
        return PolicyDecision(True, "eligible")
