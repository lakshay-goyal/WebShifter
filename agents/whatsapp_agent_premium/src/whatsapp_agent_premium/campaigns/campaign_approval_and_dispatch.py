"""Campaign approval and dispatch."""

from __future__ import annotations

import hashlib
import json
from datetime import datetime, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from whatsapp_agent_premium.application.execution_route_validation import (
    ExecutionRouteCompatibilityValidator,
)
from whatsapp_agent_premium.application.settings_models import ClientTenantSettings
from whatsapp_agent_premium.campaigns.experiment_approval_and_outcomes import (
    ExperimentApprovalAndOutcomeService,
)
from whatsapp_agent_premium.data_models.application_exceptions import (
    MessagePolicyViolationError,
    OperationConflictError,
)
from whatsapp_agent_premium.data_models.conversation_records import ConversationMessage
from whatsapp_agent_premium.data_models.marketing_campaign_records import (
    OutboundMarketingCampaign,
    WhatsAppMessageSubmission,
)
from whatsapp_agent_premium.data_models.service_interfaces import WhatsAppDeliveryClient
from whatsapp_agent_premium.data_models.time_windows import TimeWindow, get_current_utc_time
from whatsapp_agent_premium.messaging.send_permission_checks import WhatsAppSendPermissionChecker
from whatsapp_agent_premium.observability.audit_logging_and_tracing import (
    AuditLoggingAndTracingService,
)
from whatsapp_agent_premium.persistence.tenant_repository_contract import TenantRecordRepository
from whatsapp_agent_premium.privacy.customer_data_protection import (
    CustomerDataCollectionAndPrivacyService,
)


class CampaignApprovalAndDispatchService:
    """Manage immutable campaign drafts, operator approval and safe scheduled submission."""

    def __init__(
        self,
        tenant: ClientTenantSettings,
        repository: TenantRecordRepository,
        snapshots: CustomerDataCollectionAndPrivacyService,
        provider: WhatsAppDeliveryClient,
        telemetry: AuditLoggingAndTracingService,
        policy=None,
        clock=None,
    ):
        self.tenant = tenant
        self.repository = repository
        self.snapshots = snapshots
        self.provider = provider
        self.telemetry = telemetry
        self.policy = policy or WhatsAppSendPermissionChecker()
        self.clock = clock or get_current_utc_time
        self.experiments = ExperimentApprovalAndOutcomeService(tenant.id, repository)

    def _calculate_campaign_approval_fingerprint(self, campaign, template) -> str:
        payload = {
            "campaign": campaign.model_dump(mode="json"),
            "template": template.model_dump(mode="json"),
            "policy": self.tenant.policy.model_dump(mode="json"),
            "account": self.tenant.whatsapp.model_dump(mode="json"),
            "route": self.tenant.execution_route.value,
            "timezone": self.tenant.timezone,
        }
        return hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()

    def _calculate_product_catalog_fingerprint(self, campaign, snapshot):
        products = {p.id: p for p in snapshot.products}
        if any(pid not in products or not products[pid].available for pid in campaign.product_ids):
            raise MessagePolicyViolationError("Campaign catalog facts are unavailable")
        data = [products[pid].model_dump(mode="json") for pid in sorted(campaign.product_ids)]
        return hashlib.sha256(json.dumps(data, sort_keys=True).encode()).hexdigest()

    def create_campaign_draft(self, campaign: OutboundMarketingCampaign, now: datetime) -> dict:
        """Save the exact audience, template and policy fingerprint for operator review; do not enqueue messages."""
        ExecutionRouteCompatibilityValidator().validate_execution_route_and_provider(
            self.tenant, require_execution=True
        )
        if campaign.tenant_id != self.tenant.id:
            raise MessagePolicyViolationError("Campaign tenant mismatch")
        if campaign.expires_at <= now:
            raise MessagePolicyViolationError("Campaign has expired")
        self.experiments.validate_campaign_experiment_assignment(campaign)
        template = self.provider.get_current_template_approval(
            campaign.template_name, campaign.language
        )
        if template.status != "APPROVED" or template.category != "MARKETING":
            raise MessagePolicyViolationError("Current approved marketing template required")
        if any(
            len(campaign.parameters.get(c, [])) != template.parameter_count
            for c in campaign.contact_ids
        ):
            raise MessagePolicyViolationError("Template parameter count mismatch")
        item = {
            "id": campaign.id,
            "campaign": campaign.model_dump(mode="json"),
            "template": template.model_dump(mode="json"),
            "digest": self._calculate_campaign_approval_fingerprint(campaign, template),
            "status": "draft",
            "created_at": now.isoformat(),
        }
        if campaign.product_ids:
            snapshot = self.snapshots.collect_client_data(
                self.tenant.id,
                TimeWindow(start=now - timedelta(days=365), end=now + timedelta(microseconds=1)),
            )
            item["catalog_digest"] = self._calculate_product_catalog_fingerprint(campaign, snapshot)
        with self.repository.tenant_transaction(self.tenant.id):
            if self.repository.get_optional_tenant_record(
                self.tenant.id, "campaign", campaign.id
            ) or self.repository.get_optional_tenant_record(
                self.tenant.id, "campaign_dedupe", campaign.id
            ):
                raise OperationConflictError("Campaign IDs are immutable; create a new version")
            self.repository.save_tenant_record(self.tenant.id, "campaign", campaign.id, item)
            self.repository.save_tenant_record(
                self.tenant.id, "campaign_dedupe", campaign.id, {"id": campaign.id}
            )
        self.telemetry.record_audit_event(
            self.tenant.id, "campaign.drafted", campaign_id=campaign.id
        )
        return item

    def approve_reviewed_campaign(
        self, campaign_id: str, digest: str, actor: str, now: datetime
    ) -> dict:
        """Approve the supplied content fingerprint and queue each recipient once."""
        if not actor.strip():
            raise MessagePolicyViolationError("A reviewer identity is required")
        with self.repository.tenant_transaction(self.tenant.id):
            item = self.repository.get_required_tenant_record(
                self.tenant.id, "campaign", campaign_id
            )
            if item["digest"] != digest:
                raise OperationConflictError("Approval does not match reviewed content")
            if item["status"] == "approved":
                return item
            if item["status"] != "draft":
                raise OperationConflictError("Campaign cannot be approved in its current state")
            campaign = OutboundMarketingCampaign.model_validate(item["campaign"])
            template = self.provider.get_current_template_approval(
                campaign.template_name, campaign.language
            )
            if (
                self._calculate_campaign_approval_fingerprint(campaign, template) != digest
                or campaign.expires_at <= now
            ):
                raise OperationConflictError(
                    "Campaign/template/policy changed or expired; review a new version"
                )
            if campaign.product_ids:
                snapshot = self.snapshots.collect_client_data(
                    self.tenant.id,
                    TimeWindow(
                        start=now - timedelta(days=365), end=now + timedelta(microseconds=1)
                    ),
                )
                if self._calculate_product_catalog_fingerprint(campaign, snapshot) != item.get(
                    "catalog_digest"
                ):
                    raise OperationConflictError("Catalog facts changed since review")
            item.update(status="approved", approved_at=now.isoformat(), approved_by=actor)
            self.repository.save_tenant_record(self.tenant.id, "campaign", campaign_id, item)
            for contact_id in campaign.contact_ids:
                key = hashlib.sha256(f"{campaign.id}:{contact_id}".encode()).hexdigest()
                self.repository.save_tenant_record(
                    self.tenant.id,
                    "outbox",
                    key,
                    {
                        "id": key,
                        "campaign_id": campaign.id,
                        "contact_id": contact_id,
                        "status": "queued",
                        "created_at": now.isoformat(),
                    },
                )
        self.telemetry.record_audit_event(
            self.tenant.id, "campaign.approved", campaign_id=campaign_id
        )
        return item

    def cancel_campaign_and_pending_messages(self, campaign_id: str):
        """Cancel the campaign and prevent its remaining queued messages from being submitted."""
        with self.repository.tenant_transaction(self.tenant.id):
            item = self.repository.get_required_tenant_record(
                self.tenant.id, "campaign", campaign_id
            )
            item["status"] = "cancelled"
            self.repository.save_tenant_record(self.tenant.id, "campaign", campaign_id, item)
            for pending in self.repository.list_tenant_records(self.tenant.id, "outbox"):
                if pending["campaign_id"] == campaign_id and pending["status"] == "queued":
                    pending["status"] = "cancelled"
                    self.repository.save_tenant_record(
                        self.tenant.id, "outbox", pending["id"], pending
                    )

    def _count_existing_external_messages(self, snapshot, contact_id, now):
        managed = self.repository.list_tenant_records(self.tenant.id, "managed_message")
        managed_ids = {m["id"] for m in managed}
        provider_ids = {m.get("provider_id") for m in managed if m.get("provider_id")}
        external = [
            m
            for m in snapshot.messages
            if m.direction == "outbound"
            and m.id not in managed_ids
            and m.provider_id not in provider_ids
            and m.status not in {"failed", "rejected", "cancelled", "dry_run"}
        ]
        weekly = sum(
            m.contact_id == contact_id and now - timedelta(days=7) <= m.occurred_at <= now
            for m in external
        )
        zone = ZoneInfo(self.tenant.timezone)
        daily = sum(
            m.occurred_at.astimezone(zone).date() == now.astimezone(zone).date() for m in external
        )
        return weekly, daily

    def dispatch_due_approved_campaign_messages(
        self, now: datetime, limit: int = 100
    ) -> list[dict]:
        """Recheck due recipients, reserve limits atomically and submit only eligible approved messages."""
        ExecutionRouteCompatibilityValidator().validate_execution_route_and_provider(
            self.tenant, require_execution=True
        )
        if self.tenant.policy.live_sending and hasattr(
            self.provider, "verify_phone_number_belongs_to_waba"
        ):
            self.provider.verify_phone_number_belongs_to_waba()
        snapshot = self.snapshots.collect_client_data(
            self.tenant.id,
            TimeWindow(start=now - timedelta(days=365), end=now + timedelta(microseconds=1)),
        )
        results = []
        for pending in self.repository.list_tenant_records(self.tenant.id, "outbox"):
            if len(results) >= limit:
                break
            if pending["status"] != "queued":
                continue
            with self.repository.tenant_transaction(self.tenant.id):
                pending = self.repository.get_required_tenant_record(
                    self.tenant.id, "outbox", pending["id"]
                )
                if pending["status"] != "queued":
                    continue
                item = self.repository.get_optional_tenant_record(
                    self.tenant.id, "campaign", pending["campaign_id"]
                )
                if not item or item["status"] != "approved":
                    pending.update(status="blocked", reason="Campaign unavailable or cancelled")
                else:
                    campaign = OutboundMarketingCampaign.model_validate(item["campaign"])
                    self.experiments.validate_campaign_experiment_assignment(campaign)
                    if campaign.scheduled_at > now:
                        continue
                    template = self.provider.get_current_template_approval(
                        campaign.template_name, campaign.language
                    )
                    contact = next(
                        (c for c in snapshot.contacts if c.id == pending["contact_id"]), None
                    )
                    now = self.clock()
                    if contact:
                        contact = self.snapshots.apply_latest_contact_safety_updates(
                            self.tenant.id, contact
                        )
                    if not contact:
                        pending.update(status="blocked", reason="Contact unavailable")
                    elif (
                        self._calculate_campaign_approval_fingerprint(campaign, template)
                        != item["digest"]
                    ):
                        pending.update(status="blocked", reason="Approval is stale")
                    elif campaign.product_ids and self._calculate_product_catalog_fingerprint(
                        campaign, snapshot
                    ) != item.get("catalog_digest"):
                        pending.update(
                            status="blocked", reason="Catalog facts changed since review"
                        )
                    else:
                        local_now = now.astimezone(ZoneInfo(self.tenant.timezone))
                        weekly, daily, spent = (
                            self.repository.get_message_frequency_and_reserved_spend(
                                self.tenant.id, contact.id, local_now
                            )
                        )
                        external_weekly, external_daily = self._count_existing_external_messages(
                            snapshot, contact.id, now
                        )
                        decision = self.policy.check_marketing_message_permission(
                            self.tenant,
                            campaign,
                            contact,
                            template,
                            snapshot,
                            now,
                            recent_count=weekly + external_weekly,
                            daily_count=daily + external_daily,
                            spent=spent,
                            suppressed=self.snapshots.is_contact_marketing_suppressed(
                                self.tenant.id, contact
                            ),
                        )
                        if not decision.allowed:
                            temporary = set(decision.reasons) <= {
                                "quiet_hours",
                                "daily_cap",
                                "frequency_cap",
                            }
                            pending.update(
                                status="queued" if temporary else "blocked",
                                reason="; ".join(decision.reasons),
                            )
                        elif not self.tenant.policy.live_sending:
                            pending.update(status="dry_run", reason="Live sending is disabled")
                        else:
                            try:
                                reserved = self.repository.reserve_message_budget_and_frequency(
                                    self.tenant.id,
                                    pending["id"],
                                    contact.id,
                                    local_now,
                                    campaign.max_cost_per_message,
                                    self.tenant.policy.monthly_budget,
                                    max(
                                        0, self.tenant.policy.max_messages_7_days - external_weekly
                                    ),
                                    max(0, self.tenant.policy.max_messages_daily - external_daily),
                                )
                            except OperationConflictError:
                                reserved = False
                            if not reserved:
                                pending.update(
                                    status="blocked", reason="Send already reserved or cap reached"
                                )
                            else:
                                # Persist before leaving the transaction. A crash anywhere
                                # after this point holds the message for reconciliation.
                                pending.update(status="uncertain", submitted_at=now.isoformat())
                self.repository.save_tenant_record(self.tenant.id, "outbox", pending["id"], pending)
            if pending["status"] == "uncertain":
                request = WhatsAppMessageSubmission(
                    id=pending["id"],
                    tenant_id=self.tenant.id,
                    contact_id=contact.id,
                    phone=contact.phone,
                    campaign_id=campaign.id,
                    template_name=campaign.template_name,
                    language=campaign.language,
                    parameters=campaign.parameters.get(contact.id, []),
                )
                # Serialize locally committed STOP/cancel/handoff with the final
                # submission boundary. Once a provider request is in flight it
                # cannot be recalled; uncertain requests remain held after crashes.
                with self.repository.tenant_transaction(self.tenant.id):
                    if self.snapshots.is_contact_erased(self.tenant.id, contact):
                        results.append({"id": pending["id"], "status": "erased"})
                        continue
                    current = self.repository.get_optional_tenant_record(
                        self.tenant.id, "campaign", campaign.id
                    )
                    now = self.clock()
                    contact = self.snapshots.apply_latest_contact_safety_updates(
                        self.tenant.id, contact
                    )
                    runtime = (
                        self.repository.get_optional_tenant_record(
                            self.tenant.id, "runtime", "settings"
                        )
                        or {}
                    )
                    current_weekly, current_daily, current_spent = (
                        self.repository.get_message_frequency_and_reserved_spend(
                            self.tenant.id,
                            contact.id,
                            now.astimezone(ZoneInfo(self.tenant.timezone)),
                        )
                    )
                    final = self.policy.check_marketing_message_permission(
                        self.tenant,
                        campaign,
                        contact,
                        template,
                        snapshot,
                        now,
                        recent_count=max(0, current_weekly - 1) + external_weekly,
                        daily_count=max(0, current_daily - 1) + external_daily,
                        spent=max(Decimal(0), current_spent - campaign.max_cost_per_message),
                        suppressed=self.snapshots.is_contact_marketing_suppressed(
                            self.tenant.id, contact
                        ),
                    )
                    if (
                        not current
                        or current["status"] != "approved"
                        or not final.allowed
                        or runtime.get("paused")
                    ):
                        pending.update(
                            status="blocked", reason="Final policy/cancellation check failed"
                        )
                        self.repository.save_tenant_record(
                            self.tenant.id, "outbox", pending["id"], pending
                        )
                        results.append(pending)
                        continue
                    result = self.provider.submit_whatsapp_message(request)
                    pending.update(
                        status=result.status, provider_id=result.provider_id, reason=result.reason
                    )
                    self.repository.save_tenant_record(
                        self.tenant.id, "outbox", pending["id"], pending
                    )
                    if result.status == "submitted":
                        message = ConversationMessage(
                            id=pending["id"],
                            contact_id=contact.id,
                            occurred_at=now,
                            direction="outbound",
                            status="submitted",
                            campaign_id=campaign.id,
                            provider_id=result.provider_id,
                            currency=campaign.currency,
                        )
                        self.repository.save_tenant_record(
                            self.tenant.id,
                            "managed_message",
                            message.id,
                            message.model_dump(mode="json"),
                        )
            results.append(pending)
            self.telemetry.record_audit_event(
                self.tenant.id,
                "message.processed",
                message_id=pending["id"],
                campaign_id=pending["campaign_id"],
                status=pending["status"],
            )
        return results
