"""Client automation service."""

from __future__ import annotations

import hashlib
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from whatsapp_agent_premium.application.execution_route_validation import (
    ExecutionRouteCompatibilityValidator,
)
from whatsapp_agent_premium.campaigns.customer_journey_planning import (
    CustomerJourneyCampaignPlanner,
)
from whatsapp_agent_premium.data_models.application_exceptions import (
    MessagePolicyViolationError,
    OperationConflictError,
)
from whatsapp_agent_premium.data_models.conversation_records import ConversationMessage
from whatsapp_agent_premium.data_models.marketing_campaign_records import (
    WhatsAppMessageSubmission,
)
from whatsapp_agent_premium.data_models.performance_report_records import ClientPerformanceReport
from whatsapp_agent_premium.data_models.time_windows import TimeWindow, get_current_utc_time
from whatsapp_agent_premium.messaging.send_permission_checks import WhatsAppSendPermissionChecker


class ClientWhatsAppAutomationService:
    """Coordinate one client's reporting, campaigns, assistance, privacy and operational jobs."""

    def __init__(
        self,
        tenant,
        repository,
        snapshots,
        campaigns,
        review_graph,
        events,
        telemetry,
        publisher,
        delivery=None,
        clock=None,
    ):
        self.tenant, self.repository, self.snapshots = tenant, repository, snapshots
        self.campaigns, self.review_graph, self.events = campaigns, review_graph, events
        self.telemetry, self.publisher, self.delivery = telemetry, publisher, delivery
        self.clock = clock or get_current_utc_time

    def collect_latest_protected_client_data(self, now):
        """Refresh this client's records and apply current privacy, retention and safety overlays."""
        return self.snapshots.collect_client_data(
            self.tenant.id,
            TimeWindow(start=now - timedelta(days=365), end=now + timedelta(microseconds=1)),
        )

    def generate_client_performance_report(
        self, cadence: str, window: TimeWindow, now: datetime
    ) -> ClientPerformanceReport:
        """Run the scheduled review workflow and optionally deliver the saved report to the configured receiver."""
        report = self.review_graph.run_scheduled_performance_review(cadence, window, now)
        if self.delivery:
            self.deliver_saved_performance_report(report.id)
        return report

    def deliver_saved_performance_report(self, report_id):
        """Deliver a previously saved report once to the configured authenticated report receiver."""
        if not self.delivery:
            raise MessagePolicyViolationError("No report delivery endpoint configured")
        with self.repository.tenant_transaction(self.tenant.id):
            delivered = self.repository.get_optional_tenant_record(
                self.tenant.id, "report_delivery", report_id
            )
            if delivered and delivered["status"] == "delivered":
                return delivered
            report = ClientPerformanceReport.model_validate(
                self.repository.get_required_tenant_record(self.tenant.id, "report", report_id)
            )
            self.delivery.deliver_performance_report(report)
            result = {"id": report_id, "status": "delivered"}
            self.repository.save_tenant_record(self.tenant.id, "report_delivery", report_id, result)
            return result

    def propose_customer_journey_campaigns(self, now):
        """Return evidence-backed lifecycle campaign ideas; proposals do not approve or send themselves."""
        briefs = CustomerJourneyCampaignPlanner().propose_customer_journey_campaigns(
            self.collect_latest_protected_client_data(now), now
        )
        for brief in briefs:
            if not self.repository.get_optional_tenant_record(
                self.tenant.id, "journey_brief", brief["id"]
            ):
                self.repository.save_tenant_record(
                    self.tenant.id, "journey_brief", brief["id"], brief
                )
        return briefs

    def set_contact_human_handoff(self, contact_id: str, active: bool, now: datetime):
        """Persist the contact's human-control setting and cancel queued automation when takeover begins."""
        from whatsapp_agent_premium.privacy.customer_data_protection import (
            create_tenant_privacy_fingerprint,
        )

        with self.repository.tenant_transaction(self.tenant.id):
            self.repository.save_tenant_record(
                self.tenant.id,
                "contact_patch",
                create_tenant_privacy_fingerprint(self.tenant.id, contact_id),
                {
                    "id": create_tenant_privacy_fingerprint(self.tenant.id, contact_id),
                    "contact_id": contact_id,
                    "human_active": active,
                    "at": now.isoformat(),
                },
            )
            if active:
                for pending in self.repository.list_tenant_records(self.tenant.id, "outbox"):
                    if pending["contact_id"] == contact_id and pending["status"] == "queued":
                        pending["status"] = "cancelled"
                        self.repository.save_tenant_record(
                            self.tenant.id, "outbox", pending["id"], pending
                        )
        self.telemetry.record_audit_event(
            self.tenant.id, "handoff.changed", status="human" if active else "bot"
        )

    def send_requested_service_reply(
        self, contact_id: str, text: str, idempotency_key: str, now, max_cost
    ):
        """Submit explicitly supplied service text only after window, identity, budget and retry checks."""
        ExecutionRouteCompatibilityValidator().validate_execution_route_and_provider(
            self.tenant, require_execution=True
        )
        if (
            not text.strip()
            or len(text) > 4096
            or not idempotency_key
            or len(idempotency_key) > 128
        ):
            raise MessagePolicyViolationError("Bounded text and stable idempotency key required")
        snapshot = self.collect_latest_protected_client_data(now)
        contact = next((c for c in snapshot.contacts if c.id == contact_id), None)
        if not contact:
            raise MessagePolicyViolationError("Unknown contact")
        key = "service-" + idempotency_key
        request_hash = hashlib.sha256(f"{contact_id}:{text}".encode()).hexdigest()
        with self.repository.tenant_transaction(self.tenant.id):
            existing = self.repository.get_optional_tenant_record(
                self.tenant.id, "service_reply", key
            )
            if existing:
                if existing.get("request_hash") != request_hash:
                    raise OperationConflictError(
                        "Service reply key belongs to different content or contact"
                    )
                return existing
            contact = self.snapshots.apply_latest_contact_safety_updates(self.tenant.id, contact)
            decision = WhatsAppSendPermissionChecker().check_requested_service_reply_permission(
                self.tenant,
                contact,
                snapshot,
                now,
                self.snapshots.is_contact_marketing_suppressed(self.tenant.id, contact),
            )
            if not decision.allowed:
                raise MessagePolicyViolationError("; ".join(decision.reasons))
            if not self.tenant.policy.live_sending:
                return {"id": key, "status": "dry_run"}
            if (
                max_cost <= 0
                or self.tenant.policy.approved_rate_ceiling is None
                or max_cost > self.tenant.policy.approved_rate_ceiling
            ):
                raise MessagePolicyViolationError("Approved service reply rate ceiling required")
            if hasattr(self.campaigns.provider, "verify_phone_number_belongs_to_waba"):
                self.campaigns.provider.verify_phone_number_belongs_to_waba()
            reserved = self.repository.reserve_message_budget_and_frequency(
                self.tenant.id,
                key,
                contact.id,
                now.astimezone(ZoneInfo(self.tenant.timezone)),
                max_cost,
                self.tenant.policy.monthly_budget,
                self.tenant.policy.max_messages_7_days,
                self.tenant.policy.max_messages_daily,
            )
            if not reserved:
                raise OperationConflictError(
                    "This service reply was already reserved; inspect its prior outcome"
                )
                # Commit uncertainty before the irreversible HTTP operation.
            self.repository.save_tenant_record(
                self.tenant.id,
                "service_reply",
                key,
                {
                    "id": key,
                    "contact_id": contact.id,
                    "status": "uncertain",
                    "at": now.isoformat(),
                    "request_hash": request_hash,
                },
            )
        with self.repository.tenant_transaction(self.tenant.id):
            if self.snapshots.is_contact_erased(self.tenant.id, contact):
                return {"id": key, "status": "erased"}
            now = self.clock()
            contact = self.snapshots.apply_latest_contact_safety_updates(self.tenant.id, contact)
            decision = WhatsAppSendPermissionChecker().check_requested_service_reply_permission(
                self.tenant,
                contact,
                snapshot,
                now,
                self.snapshots.is_contact_marketing_suppressed(self.tenant.id, contact),
            )
            runtime = (
                self.repository.get_optional_tenant_record(self.tenant.id, "runtime", "settings")
                or {}
            )
            if not decision.allowed or runtime.get("paused"):
                result = {"id": key, "contact_id": contact.id, "status": "blocked"}
            else:
                sent = self.campaigns.provider.submit_whatsapp_message(
                    WhatsAppMessageSubmission(
                        id=key,
                        tenant_id=self.tenant.id,
                        contact_id=contact.id,
                        phone=contact.phone,
                        kind="text",
                        text=text,
                    )
                )
                result = {"id": key, "contact_id": contact.id, **sent.model_dump(mode="json")}
                if sent.status == "submitted":
                    message = ConversationMessage(
                        id=key,
                        contact_id=contact.id,
                        occurred_at=now,
                        direction="outbound",
                        actor="human",
                        status="submitted",
                        provider_id=sent.provider_id,
                    )
                    self.repository.save_tenant_record(
                        self.tenant.id, "managed_message", key, message.model_dump(mode="json")
                    )
            result.update(at=now.isoformat(), request_hash=request_hash)
            self.repository.save_tenant_record(self.tenant.id, "service_reply", key, result)
        self.telemetry.record_audit_event(
            self.tenant.id, "service_reply.processed", message_id=key, status=result["status"]
        )
        return result

    def erase_client_contact_data(self, contact_id, now):
        """Erase local dependent contact data and rewrite retained report files without segment identifiers."""
        self.snapshots.erase_contact_and_dependent_records(self.tenant.id, contact_id, now)
        for report in self.repository.list_tenant_records(self.tenant.id, "report"):
            self.publisher.publish_performance_report_files(
                ClientPerformanceReport.model_validate(report)
            )

    def remove_expired_client_history(self, now):
        """Remove history older than the client retention policy while keeping safety fingerprints."""
        cutoff = now - timedelta(days=self.tenant.retention_days)
        deleted = 0
        for kind in (
            "event",
            "managed_message",
            "audit",
            "report",
            "campaign",
            "outbox",
            "service_reply",
            "journey_brief",
        ):
            for item in self.repository.list_tenant_records(self.tenant.id, kind):
                timestamp = item.get(
                    "occurred_at",
                    item.get(
                        "at",
                        item.get("generated_at", item.get("created_at", item.get("expires_at"))),
                    ),
                )
                if kind == "campaign":
                    timestamp = item["campaign"]["expires_at"]
                if timestamp and datetime.fromisoformat(timestamp) < cutoff:
                    self.repository.delete_tenant_record(self.tenant.id, kind, item["id"])
                    if kind == "report":
                        for extension in ("json", "md", "html"):
                            (
                                self.publisher.output_dir
                                / self.tenant.id
                                / f"{item['id']}.{extension}"
                            ).unlink(missing_ok=True)
                    deleted += 1
        latest = self.repository.get_optional_tenant_record(self.tenant.id, "snapshot", "latest")
        if latest:
            for key, timestamp_key in (
                ("messages", "occurred_at"),
                ("interactions", "occurred_at"),
                ("events", "occurred_at"),
                ("orders", "created_at"),
            ):
                latest[key] = [
                    record
                    for record in latest[key]
                    if datetime.fromisoformat(record[timestamp_key]) >= cutoff
                ]
            self.repository.save_tenant_record(self.tenant.id, "snapshot", "latest", latest)
        return {"deleted": deleted, "retention_days": self.tenant.retention_days}
