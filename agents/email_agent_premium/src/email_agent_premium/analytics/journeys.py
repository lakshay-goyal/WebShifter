"""Evidence-gated journey proposals; these classes never enroll or send messages."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta
from decimal import Decimal
from typing import ClassVar
from urllib.parse import urlsplit

from ..domain import (
    Analysis,
    CampaignBrief,
    Customer,
    Event,
    Order,
    Product,
    Snapshot,
    TenantConfig,
)
from .service import ProductRecommendationService, _net, _paid, _unique


@dataclass(frozen=True)
class JourneyProposal:
    brief: CampaignBrief
    customer_ids: list[str]
    evidence: list[str]


@dataclass(frozen=True)
class JourneyDefinition:
    kind: str
    objective: str
    required_evidence: str
    event_kind: str | None = None


class JourneyCatalog:
    """Declarative feature catalog; add a definition without changing orchestration."""

    definitions: ClassVar[dict[str, JourneyDefinition]] = {
        item.kind: item
        for item in (
            JourneyDefinition(
                "welcome",
                "Welcome a verified subscriber and introduce approved brand information without inventing a signup offer.",
                "A recent verified subscription event and current marketing consent.",
                "subscribed",
            ),
            JourneyDefinition(
                "post_purchase_thanks",
                "Send a personalized relationship-building thank-you after a purchase; do not repeat an order confirmation, receipt, payment or shipping notification.",
                "A recent observed paid order and current marketing consent.",
            ),
            JourneyDefinition(
                "product_care",
                "Share only the supplied approved care instructions for the customer's purchased product.",
                "A recent observed paid order, purchased catalog product and approved care instructions.",
            ),
            JourneyDefinition(
                "review_request",
                "Invite an honest product review using only the approved review instructions, with no invented incentive or delivery claim.",
                "A recent observed paid order and approved review-request instructions.",
            ),
            JourneyDefinition(
                "browse_recovery",
                "Offer help with the recently viewed product.",
                "A verified product-view event.",
                "viewed",
            ),
            JourneyDefinition(
                "cart_recovery",
                "Provide a helpful cart reminder without inventing a discount.",
                "Verified cart abandonment, unrecovered.",
                "cart.abandoned",
            ),
            JourneyDefinition(
                "checkout_recovery",
                "Provide a helpful checkout reminder without inventing a discount.",
                "Verified checkout abandonment, unrecovered.",
                "checkout.abandoned",
            ),
            JourneyDefinition(
                "cross_sell",
                "Suggest currently available related products after a purchase.",
                "Observed purchase and verified catalog recommendations.",
            ),
            JourneyDefinition(
                "upsell",
                "Present a relevant higher-priced alternative for consideration.",
                "Observed purchase and same-category higher-priced catalog item.",
            ),
            JourneyDefinition(
                "win_back",
                "Invite an inactive purchasing customer to explore current products.",
                "Observed recency threshold and purchasable recommendations.",
            ),
            JourneyDefinition(
                "replenishment",
                "Remind a customer about the verified replenishment cycle.",
                "A purchased product with a supplied replenishment interval.",
            ),
            JourneyDefinition(
                "vip",
                "Thank a loyal customer without inventing benefits or rewards.",
                "Observed loyal/high-value segment.",
            ),
            JourneyDefinition(
                "birthday",
                "Acknowledge the customer's verified birthday event.",
                "Verified birthday event.",
                "birthday",
            ),
            JourneyDefinition(
                "anniversary",
                "Acknowledge the customer's verified anniversary event.",
                "Verified anniversary event.",
                "anniversary",
            ),
            JourneyDefinition(
                "rewards",
                "Explain the customer's verified earned reward.",
                "Verified reward event and approved reward terms.",
                "reward.earned",
            ),
            JourneyDefinition(
                "referral",
                "Acknowledge a verified completed referral.",
                "Verified referral completion and approved program facts.",
                "referral.completed",
            ),
            JourneyDefinition(
                "price_drop",
                "Inform the customer of a verified price decrease.",
                "Verified interest and price-drop event matching current catalog price.",
                "price.dropped",
            ),
            JourneyDefinition(
                "back_in_stock",
                "Inform the customer that the requested product is available.",
                "Verified stock-notification interest and in-stock product.",
                "back_in_stock",
            ),
            JourneyDefinition(
                "b2b_quote_followup",
                "Offer assistance on the verified quote request without inventing quote terms.",
                "Verified quote request from a B2B customer.",
                "quote.requested",
            ),
            JourneyDefinition(
                "b2b_reorder",
                "Offer a reminder based on the customer's supplied reorder cycle.",
                "Observed B2B order and verified reorder interval.",
            ),
            JourneyDefinition(
                "b2b_nurture",
                "Introduce approved wholesale information to an approved account.",
                "Verified B2B account approval and approved wholesale information.",
                "account.approved",
            ),
            JourneyDefinition(
                "newsletter",
                "Share an approved educational or brand update.",
                "Operator-approved newsletter facts and schedule.",
            ),
            JourneyDefinition(
                "new_launch",
                "Introduce a verified new product.",
                "Operator-approved launch facts, schedule and available catalog product.",
            ),
            JourneyDefinition(
                "seasonal_campaign",
                "Explain the approved seasonal campaign.",
                "Operator-approved seasonal facts and schedule; no guessed promotions.",
            ),
        )
    }

    def get(self, kind: str) -> JourneyDefinition:
        try:
            return self.definitions[kind]
        except KeyError as error:
            raise ValueError(f"Unknown journey kind: {kind}") from error


class RecoveryCancellationService:
    """A purchase since the trigger cancels recovery for that customer."""

    def cancelled(self, snapshot: Snapshot, event: Event, as_of: datetime) -> bool:
        if any(
            order.customer_id == event.customer_id
            and event.occurred_at <= order.occurred_at <= as_of
            and _paid(order)
            and _net(order) > 0
            for order in snapshot.orders
        ):
            return True
        return any(
            other.customer_id == event.customer_id
            and other.kind == "checkout.recovered"
            and event.occurred_at <= other.occurred_at <= as_of
            for other in snapshot.events
        )


@dataclass(frozen=True)
class RecoveryStrategy:
    objective: str
    evidence: str


class RecoveryStrategyService:
    """Choose trust, relationship or concierge emphasis from observed segments."""

    def select(
        self, customer_id: str, kind: str, segments: dict[str, set[str]]
    ) -> RecoveryStrategy:
        context = (
            "the viewed product" if kind == "browse_recovery" else "the abandoned shopping journey"
        )
        if customer_id in segments.get("high_value_customers", set()):
            return RecoveryStrategy(
                f"Offer a concierge-style invitation to ask questions about {context}. "
                "Use approved contact/support facts only; do not promise a dedicated service or invent a discount.",
                "segment:high_value_customers",
            )
        if customer_id in (
            segments.get("loyal_customers", set()) | segments.get("returning_customers", set())
        ):
            return RecoveryStrategy(
                f"Provide a personalized reminder about {context} for an observed returning customer. "
                "Use a helpful relationship-focused tone; do not invent rewards or discounts.",
                "segment:returning_or_loyal_customers",
            )
        return RecoveryStrategy(
            f"Build trust and offer help with {context}, using only approved brand, product and support facts. "
            "Do not invent guarantees, shipping promises or a first-order discount.",
            "strategy:trust_first_without_verified_repeat_purchase",
        )


@dataclass(frozen=True)
class PostPurchaseIntent:
    kind: str
    product_ids: list[str]
    fact_keys: list[str]


class PostPurchaseJourneyService:
    """Plan marketing follow-ups separately from client-owned transaction notices."""

    def intents(
        self, order: Order, products: dict[str, Product], facts: dict[str, str], now: datetime
    ) -> list[PostPurchaseIntent]:
        if not now - timedelta(days=7) <= order.occurred_at <= now:
            return []
        purchased = [pid for pid in order.product_ids if pid in products]
        result = [PostPurchaseIntent("post_purchase_thanks", purchased, [])]
        for pid in purchased:
            key = f"product_care.{pid}.instructions"
            if facts.get(key):
                result.append(PostPurchaseIntent("product_care", [pid], [key]))
        # General care instructions are only selected when there is no matching
        # product-specific fact; operators must confirm their applicability.
        if (
            purchased
            and not any(intent.kind == "product_care" for intent in result)
            and facts.get("product_care.instructions")
        ):
            result.append(
                PostPurchaseIntent("product_care", purchased, ["product_care.instructions"])
            )
        if facts.get("review_request.instructions"):
            result.append(
                PostPurchaseIntent("review_request", purchased, ["review_request.instructions"])
            )
        return result


class CampaignCalendarService:
    """Calendar entries are proposals from approved facts, not invented sale dates."""

    def plan(self, config: TenantConfig, start: datetime, days: int = 30) -> list[dict[str, str]]:
        entries: list[dict[str, str]] = []
        for kind in ("newsletter", "new_launch", "seasonal_campaign"):
            raw_date = config.approved_facts.get(f"{kind}.date")
            objective = config.approved_facts.get(f"{kind}.objective")
            if not raw_date or not objective:
                continue
            try:
                scheduled = datetime.fromisoformat(raw_date)
            except ValueError:
                continue
            if scheduled.tzinfo is not None and start <= scheduled < start + timedelta(days=days):
                entries.append(
                    {
                        "kind": kind,
                        "scheduled_at": scheduled.isoformat(),
                        "objective": objective,
                        "status": "proposed; approval required",
                    }
                )
        return sorted(entries, key=lambda entry: entry["scheduled_at"])


class JourneyPlanner:
    """Generate bounded, personalized proposals from factual evidence and segments."""

    def __init__(
        self,
        config: TenantConfig,
        catalog: JourneyCatalog | None = None,
        cancellation: RecoveryCancellationService | None = None,
        max_proposals: int = 500,
        recovery_strategy: RecoveryStrategyService | None = None,
        post_purchase: PostPurchaseJourneyService | None = None,
    ):
        self.config = config
        self.catalog = catalog or JourneyCatalog()
        self.cancellation = cancellation or RecoveryCancellationService()
        self.max_proposals = max_proposals
        self.recovery_strategy = recovery_strategy or RecoveryStrategyService()
        self.post_purchase = post_purchase or PostPurchaseJourneyService()

    def plan(self, snapshot: Snapshot, analysis: Analysis, now: datetime) -> list[JourneyProposal]:
        if snapshot.tenant_id != self.config.id or analysis.tenant_id != self.config.id:
            raise ValueError("Journey planning tenant mismatch")
        eligible = {
            customer.id: customer
            for customer in _unique(snapshot.customers)
            if customer.marketing_consent is True and not customer.suppressed and customer.email
        }
        products = {
            product.id: product for product in snapshot.products if self._purchasable(product)
        }
        recs = ProductRecommendationService(self.config.currency).recommend(snapshot, now)
        segments = {segment.name: set(segment.customer_ids) for segment in analysis.segments}
        proposals: dict[tuple[str, str], JourneyProposal] = {}

        def propose(
            kind: str,
            customer: Customer,
            product_ids: list[str],
            evidence: list[str],
            facts: dict[str, str] | None = None,
            objective: str | None = None,
        ) -> None:
            if len(proposals) >= self.max_proposals:
                return
            definition = self.catalog.get(kind)
            verified = {
                key: self.config.approved_facts[key]
                for key in (facts or {})
                if key in self.config.approved_facts
            }
            proposals[(kind, customer.id)] = JourneyProposal(
                brief=CampaignBrief(
                    kind=kind,
                    objective=objective or definition.objective,
                    segment=f"{kind}:{customer.id}",
                    product_ids=[pid for pid in product_ids if pid in products],
                    verified_facts=verified,
                ),
                customer_ids=[customer.id],
                evidence=evidence,
            )

        event_definitions = {
            definition.event_kind: definition
            for definition in self.catalog.definitions.values()
            if definition.event_kind
        }
        latest_events = sorted(
            _unique(snapshot.events), key=lambda event: (event.occurred_at, event.id)
        )
        for event in latest_events:
            customer = eligible.get(event.customer_id)
            definition = event_definitions.get(event.kind)
            if (
                customer is None
                or definition is None
                or not now - timedelta(days=7) <= event.occurred_at <= now
            ):
                continue
            kind = definition.kind
            strategy = None
            product_id = event.properties.get("product_id")
            product_ids = (
                [str(product_id)] if product_id is not None and str(product_id) in products else []
            )
            if kind in {"browse_recovery", "cart_recovery", "checkout_recovery"}:
                if self.cancellation.cancelled(snapshot, event, now):
                    continue
                if kind == "browse_recovery" and not product_ids:
                    continue
                strategy = self.recovery_strategy.select(customer.id, kind, segments)
            if kind in {"price_drop", "back_in_stock"}:
                if not product_ids or event.properties.get("requested_notification") is not True:
                    continue
                if kind == "price_drop":
                    try:
                        old = Decimal(str(event.properties["previous_price"]))
                        new = Decimal(str(event.properties["current_price"]))
                    except (ValueError, KeyError, ArithmeticError):
                        continue
                    if not old > new or new != products[product_ids[0]].price:
                        continue
            if kind.startswith("b2b_") and customer.traits.get("b2b") is not True:
                continue
            fact_keys = {
                "rewards": "rewards.terms",
                "referral": "referral.terms",
                "b2b_nurture": "b2b.information",
            }
            key = fact_keys.get(kind)
            if key and key not in self.config.approved_facts:
                continue
            evidence = [f"event:{event.id}"]
            if strategy:
                evidence.append(strategy.evidence)
            facts = {key: ""} if key else {}
            if kind == "welcome":
                facts = {
                    key: "" for key in self.config.approved_facts if key.startswith("welcome.")
                }
            if strategy:
                facts.update(
                    {
                        key: ""
                        for key in self.config.approved_facts
                        if key.startswith(("brand.", "support.", "returns.", "shipping."))
                    }
                )
            propose(
                kind,
                customer,
                product_ids,
                evidence,
                facts,
                objective=strategy.objective if strategy else None,
            )

        for customer in eligible.values():
            orders = [
                order
                for order in _unique(snapshot.orders)
                if order.customer_id == customer.id
                and _paid(order)
                and _net(order) > 0
                and order.currency == self.config.currency
                and order.occurred_at <= now
            ]
            if orders:
                latest = max(orders, key=lambda order: order.occurred_at)
                for intent in self.post_purchase.intents(
                    latest, products, self.config.approved_facts, now
                ):
                    propose(
                        intent.kind,
                        customer,
                        intent.product_ids,
                        [f"order:{latest.id}"],
                        {key: "" for key in intent.fact_keys},
                    )
                if now - timedelta(days=30) <= latest.occurred_at and recs.get(customer.id):
                    propose("cross_sell", customer, recs[customer.id], [f"order:{latest.id}"])
                    owned_products = [
                        products[pid] for pid in latest.product_ids if pid in products
                    ]
                    upgrades = [
                        product.id
                        for product in products.values()
                        if product.id not in latest.product_ids
                        and any(
                            product.price > owned.price
                            and set(product.categories) & set(owned.categories)
                            for owned in owned_products
                        )
                    ]
                    if upgrades:
                        propose("upsell", customer, upgrades[:3], [f"order:{latest.id}"])
                for order in orders:
                    due_products = [
                        pid
                        for pid in order.product_ids
                        if pid in products
                        and products[pid].replenishment_days is not None
                        and timedelta(days=products[pid].replenishment_days)
                        <= now - order.occurred_at
                        < timedelta(days=products[pid].replenishment_days + 7)
                        and not any(
                            other.occurred_at > order.occurred_at and pid in other.product_ids
                            for other in orders
                        )
                    ]
                    if due_products:
                        propose("replenishment", customer, due_products, [f"order:{order.id}"])
                reorder_days = customer.traits.get("reorder_days")
                if (
                    customer.traits.get("b2b") is True
                    and isinstance(reorder_days, int)
                    and not isinstance(reorder_days, bool)
                    and reorder_days > 0
                    and reorder_days <= (now - latest.occurred_at).days < reorder_days + 7
                ):
                    propose(
                        "b2b_reorder",
                        customer,
                        latest.product_ids,
                        [f"order:{latest.id}", "customer.traits.reorder_days"],
                    )
            if customer.id in segments.get("at_risk_customers", set()) and recs.get(customer.id):
                propose("win_back", customer, recs[customer.id], ["segment:at_risk_customers"])
            if customer.id in segments.get("loyal_customers", set()) | segments.get(
                "high_value_customers", set()
            ):
                propose("vip", customer, recs.get(customer.id, []), ["segment:loyal_or_high_value"])

        for entry in CampaignCalendarService().plan(self.config, now):
            kind = entry["kind"]
            fact_keys = {
                key: "" for key in self.config.approved_facts if key.startswith(f"{kind}.")
            }
            selected = self.config.approved_facts.get(f"{kind}.product_id")
            if kind == "new_launch" and selected not in products:
                continue
            for customer in eligible.values():
                propose(
                    kind,
                    customer,
                    [selected] if selected in products else [],
                    [f"approved_fact:{kind}.date", f"approved_fact:{kind}.objective"],
                    fact_keys,
                )
        return list(proposals.values())

    def _purchasable(self, product: Product) -> bool:
        url = urlsplit(product.url)
        return (
            product.available
            and product.inventory is not None
            and product.inventory > 0
            and product.currency == self.config.currency
            and url.scheme == "https"
            and bool(url.netloc)
        )
