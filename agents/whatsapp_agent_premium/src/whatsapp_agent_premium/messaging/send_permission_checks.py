"""Send permission checks."""

from __future__ import annotations

import re
from datetime import datetime, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from whatsapp_agent_premium.application.execution_route_validation import (
    ExecutionRouteCompatibilityValidator,
)
from whatsapp_agent_premium.application.settings_models import ClientTenantSettings
from whatsapp_agent_premium.data_models.application_exceptions import PremiumServiceError
from whatsapp_agent_premium.data_models.collected_client_data import CollectedClientData
from whatsapp_agent_premium.data_models.commerce_records import CustomerContact
from whatsapp_agent_premium.data_models.marketing_campaign_records import (
    MessageSendPermission,
    OutboundMarketingCampaign,
    WhatsAppMessageTemplate,
)


class WhatsAppMarketingConsentValidator:
    """A known phone number or identity link is never marketing consent."""

    def has_explicit_marketing_consent(self, contact: CustomerContact, now: datetime) -> bool:
        return (
            contact.marketing_consent == "granted"
            and bool(contact.consent_evidence and contact.consent_evidence.strip())
            and contact.consent_at is not None
            and contact.consent_at <= now
        )


class ApprovedMarketingTemplateValidator:
    """Only the provider's approved locale/category and body parameters are usable."""

    def find_template_permission_violations(
        self,
        tenant: ClientTenantSettings,
        campaign: OutboundMarketingCampaign,
        contact: CustomerContact,
        template: WhatsAppMessageTemplate,
    ) -> list[str]:
        reasons = []
        if template.status != "APPROVED":
            reasons.append("template_not_approved")
        if (
            template.name != campaign.template_name
            or template.language != campaign.language
            or template.category != campaign.category
            or template.waba_id != tenant.whatsapp.waba_id
        ):
            reasons.append("template_mismatch")
        if template.quality in {"RED", "LOW"}:
            reasons.append("template_quality_low")
        parameters = campaign.parameters.get(contact.id, [])
        if len(parameters) != template.parameter_count or any(
            not value.strip() or len(value) > 1024 for value in parameters
        ):
            reasons.append("template_parameters")
        return reasons


class WhatsAppSendPermissionChecker:
    """Return all policy failures so an operator can fix the actual blockers.

    Counts and spend must include the worker's durable pending reservations. The
    repository is responsible for making their check and reservation atomic.
    """

    def __init__(
        self,
        consent: WhatsAppMarketingConsentValidator | None = None,
        templates: ApprovedMarketingTemplateValidator | None = None,
    ):
        self.consent = consent or WhatsAppMarketingConsentValidator()
        self.templates = templates or ApprovedMarketingTemplateValidator()

    def check_marketing_message_permission(
        self,
        tenant: ClientTenantSettings,
        campaign: OutboundMarketingCampaign,
        contact: CustomerContact,
        template: WhatsAppMessageTemplate,
        snapshot: CollectedClientData,
        now: datetime,
        recent_count: int = 0,
        daily_count: int = 0,
        spent: Decimal = Decimal(0),
        suppressed: bool = False,
    ) -> MessageSendPermission:
        if now.tzinfo is None or now.utcoffset() is None:
            return MessageSendPermission(allowed=False, reasons=["timezone_required"])
        reasons = self._find_shared_contact_permission_violations(
            tenant, contact, snapshot, now, suppressed
        )
        try:
            ExecutionRouteCompatibilityValidator().validate_execution_route_and_provider(
                tenant, require_execution=True
            )
        except PremiumServiceError:
            reasons.append("execution_unavailable")
        if campaign.tenant_id != tenant.id:
            reasons.append("tenant_mismatch")
        if contact.id not in campaign.contact_ids:
            reasons.append("audience_mismatch")
        if not self.consent.has_explicit_marketing_consent(contact, now):
            reasons.append("consent_missing")
        if now < campaign.scheduled_at:
            reasons.append("not_due")
        if now >= campaign.expires_at:
            reasons.append("campaign_expired")
        if contact.country in tenant.policy.blocked_countries:
            reasons.append("destination_blocked")
        if not contact.country or contact.country not in tenant.policy.allowed_countries:
            reasons.append("destination_not_allowed")
        digits = (contact.phone or "").lstrip("+")
        # +1 covers the North American numbering plan. A deliberately false
        # country label must not bypass the conservative US marketing block.
        if "US" in tenant.policy.blocked_countries and digits.startswith("1"):
            reasons.append("destination_blocked")
        if contact.country == "IN" and not (digits.startswith("91") and len(digits) == 12):
            reasons.append("destination_phone_mismatch")
        reasons.extend(
            self.templates.find_template_permission_violations(tenant, campaign, contact, template)
        )
        if recent_count < 0 or daily_count < 0 or spent < 0:
            reasons.append("invalid_usage")
        if recent_count >= tenant.policy.max_messages_7_days:
            reasons.append("frequency_cap")
        if daily_count >= tenant.policy.max_messages_daily:
            reasons.append("daily_cap")
        if campaign.currency != tenant.policy.currency:
            reasons.append("currency_mismatch")
        if spent + campaign.max_cost_per_message > tenant.policy.monthly_budget:
            reasons.append("budget_exceeded")
        if (
            tenant.policy.approved_rate_ceiling is None
            or campaign.max_cost_per_message > tenant.policy.approved_rate_ceiling
        ):
            reasons.append("rate_ceiling_unapproved")
        if self._is_client_quiet_hour(tenant, now):
            reasons.append("quiet_hours")
        products = {product.id: product for product in snapshot.products}
        if any(pid not in products or not products[pid].available for pid in campaign.product_ids):
            reasons.append("product_unavailable")
        if any(
            products[pid].currency != campaign.currency
            for pid in campaign.product_ids
            if pid in products
        ):
            reasons.append("product_currency_mismatch")
        if campaign.checkout_token:
            if any(
                order.checkout_token == campaign.checkout_token
                and order.status not in {"cancelled", "failed"}
                for order in snapshot.orders
            ):
                reasons.append("checkout_completed")
            if any(
                event.checkout_token == campaign.checkout_token
                and event.kind in {"checkout.completed", "order.created", "order.paid"}
                for event in snapshot.events
            ):
                reasons.append("checkout_completed")
            abandoned = [
                event
                for event in snapshot.events
                if event.checkout_token == campaign.checkout_token
                and event.kind in {"checkout.abandoned", "cart.abandoned"}
                and event.occurred_at <= now
            ]
            if not abandoned:
                reasons.append("abandonment_unconfirmed")
        return MessageSendPermission(allowed=not reasons, reasons=list(dict.fromkeys(reasons)))

    def check_requested_service_reply_permission(
        self,
        tenant: ClientTenantSettings,
        contact: CustomerContact,
        snapshot: CollectedClientData,
        now: datetime,
        suppressed: bool = False,
    ) -> MessageSendPermission:
        """Eligibility for a requested service reply, never unrelated marketing."""
        if now.tzinfo is None or now.utcoffset() is None:
            return MessageSendPermission(allowed=False, reasons=["timezone_required"])
        reasons = self._find_shared_contact_permission_violations(
            tenant, contact, snapshot, now, suppressed
        )
        try:
            ExecutionRouteCompatibilityValidator().validate_execution_route_and_provider(
                tenant, require_execution=True
            )
        except PremiumServiceError:
            reasons.append("execution_unavailable")
        inbound = contact.last_inbound_at
        if inbound is None or inbound > now or now - inbound >= timedelta(hours=24):
            reasons.append("service_window_closed")
        return MessageSendPermission(allowed=not reasons, reasons=list(dict.fromkeys(reasons)))

    def _find_shared_contact_permission_violations(
        self,
        tenant: ClientTenantSettings,
        contact: CustomerContact,
        snapshot: CollectedClientData,
        now: datetime,
        suppressed: bool,
    ) -> list[str]:
        reasons = []
        if now.tzinfo is None:
            return ["timezone_required"]
        if snapshot.tenant_id != tenant.id:
            reasons.append("tenant_mismatch")
        if contact.id not in {item.id for item in snapshot.contacts}:
            reasons.append("contact_missing")
        if not contact.phone or not re.fullmatch(r"\+?[1-9]\d{7,14}", contact.phone):
            reasons.append("invalid_phone")
        if tenant.policy.paused:
            reasons.append("marketing_paused")
        if contact.human_active:
            reasons.append("human_takeover")
        age = now - snapshot.collected_at
        if age < timedelta(0) or age > timedelta(minutes=tenant.policy.max_snapshot_age_minutes):
            reasons.append("snapshot_stale")
        if suppressed or any(
            event.kind in {"contact.opted_out", "customer.opted_out"}
            and event.contact_id == contact.id
            and event.occurred_at <= now
            for event in snapshot.events
        ):
            reasons.append("suppressed")
        return reasons

    @staticmethod
    def _is_client_quiet_hour(tenant: ClientTenantSettings, now: datetime) -> bool:
        start, end = tenant.policy.quiet_start_hour, tenant.policy.quiet_end_hour
        hour = now.astimezone(ZoneInfo(tenant.timezone)).hour
        if start == end:
            return False
        return start <= hour < end if start < end else hour >= start or hour < end
