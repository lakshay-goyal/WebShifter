"""Event ingestion and receipts."""

from __future__ import annotations

import hashlib
from datetime import datetime, timedelta
from typing import ClassVar

from whatsapp_agent_premium.application.settings_models import ClientTenantSettings
from whatsapp_agent_premium.data_models.application_exceptions import DataCollectionError
from whatsapp_agent_premium.data_models.collected_client_data import CollectedClientData
from whatsapp_agent_premium.data_models.commerce_records import CustomerContact
from whatsapp_agent_premium.data_models.conversation_records import (
    ConversationMessage,
    CustomerActivityEvent,
)
from whatsapp_agent_premium.messaging.meta_webhook_event_parsing import (
    MetaWhatsAppWebhookEventParser,
)
from whatsapp_agent_premium.observability.audit_logging_and_tracing import (
    AuditLoggingAndTracingService,
)
from whatsapp_agent_premium.persistence.transactional_sql_repository import (
    TransactionalSqlTenantRepository,
)
from whatsapp_agent_premium.privacy.customer_data_protection import (
    CustomerDataCollectionAndPrivacyService,
    create_tenant_privacy_fingerprint,
    normalize_phone_number_digits,
)


class StoreAndWhatsAppEventIngestionService:
    """Coordinate event dedupe, STOP overlays and monotonic receipt application."""

    handoff_words = frozenset({"human", "agent", "talk to human", "speak to human"})
    delivery_rank: ClassVar[dict[str, int]] = {
        "queued": 0,
        "submitted": 1,
        "sent": 2,
        "delivered": 3,
        "read": 4,
    }
    shopify_topics: ClassVar[dict[str, str]] = {
        "checkouts/create": "checkout.created",
        "checkouts/update": "checkout.updated",
        "orders/create": "checkout.completed",
        "orders/paid": "checkout.completed",
    }

    def __init__(
        self,
        tenant: ClientTenantSettings,
        repository: TransactionalSqlTenantRepository,
        snapshots: CustomerDataCollectionAndPrivacyService,
        telemetry: AuditLoggingAndTracingService,
    ):
        self.tenant = tenant
        self.repository = repository
        self.snapshots = snapshots
        self.telemetry = telemetry
        self.parser = MetaWhatsAppWebhookEventParser()

    def ingest_verified_meta_webhook(self, payload: dict, now: datetime) -> dict:
        """Ingest only after the caller verifies Meta's raw-body signature."""
        events = self.parser.parse_meta_webhook_events(payload, self.tenant)
        if len(events) > 1000:
            raise DataCollectionError("Webhook contains too many normalized events")
        counts = {"accepted": 0, "duplicates": 0, "erased": 0}
        with self.repository.tenant_transaction(self.tenant.id):
            contacts = self._get_last_collected_contacts()
            for event in events:
                self._validate_event_timestamp(event.occurred_at, now)
                if self._was_event_already_processed(event.id):
                    counts["duplicates"] += 1
                    continue
                raw_phone = event.data.pop("phone", None)
                if raw_phone and not 7 <= len(normalize_phone_number_digits(raw_phone)) <= 15:
                    raise DataCollectionError(
                        "Provider contact phone is not a usable international identifier"
                    )
                contact = self._find_unambiguous_contact_by_phone(contacts, raw_phone)
                if raw_phone:
                    event.data["phone_fingerprint"] = create_tenant_privacy_fingerprint(
                        self.tenant.id, normalize_phone_number_digits(raw_phone)
                    )
                if contact:
                    event.contact_id = contact.id
                    if contact.identity_verified:
                        event.customer_id = contact.customer_id
                elif raw_phone:
                    event.contact_id = "wa:" + create_tenant_privacy_fingerprint(
                        self.tenant.id, normalize_phone_number_digits(raw_phone)
                    )
                if self._is_event_customer_erased(
                    event.contact_id, event.data.get("phone_fingerprint"), event.customer_id
                ):
                    self._record_event_processing_fingerprint(event.id, event.kind, now)
                    counts["erased"] += 1
                    continue
                if event.kind == "message.inbound":
                    self._save_inbound_message_and_handoff(event, contact, raw_phone)
                elif event.kind == "contact.opted_out":
                    self.snapshots.suppress_contact_marketing(
                        self.tenant.id,
                        event.contact_id or "unknown",
                        "provider_stop",
                        now,
                        raw_phone,
                    )
                elif event.kind == "message.status":
                    applied = self._apply_delivery_receipt_to_saved_message(event)
                    if applied is None:
                        self._record_event_processing_fingerprint(event.id, event.kind, now)
                        counts["erased"] += 1
                        continue
                    event.data["reconciled"] = applied
                self.repository.save_tenant_record(
                    self.tenant.id, "event", event.id, event.model_dump(mode="json")
                )
                self._record_event_processing_fingerprint(event.id, event.kind, now)
                counts["accepted"] += 1
        self.telemetry.record_audit_event(
            self.tenant.id, "events.meta_ingested", count=counts["accepted"]
        )
        return counts

    def ingest_verified_shopify_webhook(
        self, payload: dict, topic: str, event_id: str, now: datetime
    ) -> dict:
        """Normalize authenticated store observations, never infer abandonment.

        `orders/create` proves checkout completion even if payment is pending; it
        cancels marketing recovery but does not claim revenue/payment completion.
        """
        if topic not in self.shopify_topics:
            raise DataCollectionError("Unsupported Shopify webhook topic")
        if not event_id or len(event_id) > 512:
            raise DataCollectionError("Shopify event identity is missing or invalid")
        checkout_token = (
            payload.get("token")
            if topic.startswith("checkouts/")
            else payload.get("checkout_token")
        )
        if not checkout_token or not isinstance(checkout_token, str) or len(checkout_token) > 512:
            raise DataCollectionError("Shopify webhook requires an authoritative checkout token")
        customer = payload.get("customer") or {}
        customer_id = None
        if customer.get("id") is not None:
            raw_id = str(customer["id"])
            customer_id = (
                raw_id
                if raw_id.startswith("gid://shopify/Customer/")
                else f"gid://shopify/Customer/{raw_id}"
            )
        occurred = self._parse_shopify_event_timestamp(
            payload.get("updated_at") or payload.get("created_at"), now
        )
        self._validate_event_timestamp(occurred, now)
        identity = hashlib.sha256(f"{self.tenant.id}:shopify:{event_id}".encode()).hexdigest()
        counts = {"accepted": 0, "duplicates": 0, "erased": 0}
        with self.repository.tenant_transaction(self.tenant.id):
            if self._was_event_already_processed(identity):
                counts["duplicates"] = 1
                return counts
            contact = self._find_verified_contact_for_store_customer(
                self._get_last_collected_contacts(), customer_id
            )
            canonical_id = contact.id if contact else None
            if self._is_event_customer_erased(canonical_id, None, customer_id):
                self._record_event_processing_fingerprint(identity, "shopify", now)
                counts["erased"] = 1
                return counts
            data = {
                "source": "shopify_webhook",
                "topic": topic,
                "payment_confirmed": topic == "orders/paid",
            }
            event = CustomerActivityEvent(
                id=identity,
                kind=self.shopify_topics[topic],
                occurred_at=occurred,
                contact_id=canonical_id,
                customer_id=customer_id,
                checkout_token=checkout_token,
                data=data,
            )
            self.repository.save_tenant_record(
                self.tenant.id, "event", identity, event.model_dump(mode="json")
            )
            self._record_event_processing_fingerprint(identity, event.kind, now)
            counts["accepted"] = 1
        self.telemetry.record_audit_event(
            self.tenant.id, "events.shopify_ingested", event_id=identity, count=1
        )
        return counts

    def reconcile_pending_delivery_receipts(self, now: datetime) -> dict:
        """Match retained early receipts once the durable provider mapping exists."""
        counts = {"matched": 0, "pending": 0, "erased": 0}
        with self.repository.tenant_transaction(self.tenant.id):
            for record in self.repository.list_tenant_records(self.tenant.id, "event"):
                event = CustomerActivityEvent.model_validate(record)
                if event.kind != "message.status" or event.data.get("reconciled"):
                    continue
                if self._is_event_customer_erased(
                    event.contact_id, event.data.get("phone_fingerprint"), event.customer_id
                ):
                    self.repository.delete_tenant_record(self.tenant.id, "event", event.id)
                    counts["erased"] += 1
                    continue
                applied = self._apply_delivery_receipt_to_saved_message(event)
                if applied is None:
                    self.repository.delete_tenant_record(self.tenant.id, "event", event.id)
                    counts["erased"] += 1
                elif applied:
                    event.data["reconciled"] = True
                    self.repository.save_tenant_record(
                        self.tenant.id, "event", event.id, event.model_dump(mode="json")
                    )
                    counts["matched"] += 1
                else:
                    counts["pending"] += 1
        self.telemetry.record_audit_event(
            self.tenant.id, "events.receipts_reconciled", count=counts["matched"]
        )
        return counts

    def _save_inbound_message_and_handoff(
        self, event: CustomerActivityEvent, contact: CustomerContact | None, raw_phone: str | None
    ):
        if not event.contact_id:
            raise DataCollectionError("Incoming event has no normalized contact")
        handoff = str(event.data.get("body_redacted", "")).strip().casefold() in self.handoff_words
        values = [event.contact_id]
        if raw_phone:
            values.append(normalize_phone_number_digits(raw_phone))
        for value in values:
            key = create_tenant_privacy_fingerprint(self.tenant.id, value)
            patch = self.repository.get_optional_tenant_record(
                self.tenant.id, "contact_patch", key
            ) or {
                "id": key,
                "contact_id": event.contact_id,
            }
            previous = (
                datetime.fromisoformat(patch["last_inbound_at"])
                if patch.get("last_inbound_at")
                else None
            )
            if not previous or event.occurred_at > previous:
                patch["last_inbound_at"] = event.occurred_at.isoformat()
            if handoff or (contact and contact.human_active):
                patch["human_active"] = True
            self.repository.save_tenant_record(self.tenant.id, "contact_patch", key, patch)
        message = ConversationMessage(
            id="inbound:" + event.id,
            contact_id=event.contact_id,
            occurred_at=event.occurred_at,
            direction="inbound",
            actor="customer",
            status="received",
            provider_id=event.data.get("provider_id"),
            body_redacted=event.data.get("body_redacted"),
        )
        self.repository.save_tenant_record(
            self.tenant.id, "managed_message", message.id, message.model_dump(mode="json")
        )

    def _apply_delivery_receipt_to_saved_message(self, event: CustomerActivityEvent) -> bool | None:
        provider_id = event.data.get("provider_id")
        messages = [
            m
            for m in self.repository.list_tenant_records(self.tenant.id, "managed_message")
            if m.get("provider_id") == provider_id and m.get("direction") == "outbound"
        ]
        outboxes = [
            o
            for o in self.repository.list_tenant_records(self.tenant.id, "outbox")
            if o.get("provider_id") == provider_id
        ]
        if len(messages) > 1 or len(outboxes) > 1:
            raise DataCollectionError("Provider receipt has ambiguous local message mapping")
        if not messages and not outboxes:
            return False
        target = messages[0] if messages else outboxes[0]
        contact_id = target["contact_id"]
        if (
            event.contact_id
            and not event.contact_id.startswith("wa:")
            and event.contact_id != contact_id
        ):
            raise DataCollectionError(
                "Provider receipt contact does not match local message mapping"
            )
        event.contact_id = contact_id
        if self._is_event_customer_erased(contact_id, event.data.get("phone_fingerprint")):
            return None
        state = event.data["status"]
        if messages:
            message = ConversationMessage.model_validate(messages[0])
        else:
            pending = outboxes[0]
            occurred = self._parse_shopify_event_timestamp(
                pending.get("submitted_at") or pending.get("created_at"), event.occurred_at
            )
            message = ConversationMessage(
                id=pending["id"],
                contact_id=contact_id,
                occurred_at=occurred,
                direction="outbound",
                status=pending.get("status", "submitted"),
                provider_id=provider_id,
                campaign_id=pending.get("campaign_id"),
            )
        message.status = self._resolve_monotonic_delivery_status(message.status, state)
        if state == "read":
            message.read_at = (
                min(message.read_at, event.occurred_at) if message.read_at else event.occurred_at
            )
        elif state == "delivered":
            message.delivered_at = (
                min(message.delivered_at, event.occurred_at)
                if message.delivered_at
                else event.occurred_at
            )
        self.repository.save_tenant_record(
            self.tenant.id, "managed_message", message.id, message.model_dump(mode="json")
        )
        if outboxes:
            pending = outboxes[0]
            pending["status"] = self._resolve_monotonic_delivery_status(
                pending.get("status", "submitted"), state
            )
            pending["provider_status"] = state
            if state == "failed":
                pending["failure_observed_at"] = event.occurred_at.isoformat()
            self.repository.save_tenant_record(self.tenant.id, "outbox", pending["id"], pending)
        return True

    def _resolve_monotonic_delivery_status(self, current: str, observed: str) -> str:
        if observed in {"failed", "deleted"}:
            return current if self.delivery_rank.get(current, 0) >= 3 else observed
        return (
            observed
            if self.delivery_rank.get(observed, -1) > self.delivery_rank.get(current, -1)
            else current
        )

    def _get_last_collected_contacts(self) -> list[CustomerContact]:
        latest = self.repository.get_optional_tenant_record(self.tenant.id, "snapshot", "latest")
        return CollectedClientData.model_validate(latest).contacts if latest else []

    @staticmethod
    def _find_unambiguous_contact_by_phone(
        contacts: list[CustomerContact], raw_phone: str | None
    ) -> CustomerContact | None:
        if not raw_phone:
            return None
        matches = [
            c
            for c in contacts
            if c.phone
            and normalize_phone_number_digits(c.phone) == normalize_phone_number_digits(raw_phone)
        ]
        # Ambiguous phone matches cannot verify an account association. Keep an
        # unlinked phone alias so STOP can still suppress every matching phone.
        if len(matches) > 1:
            return None
        return matches[0] if matches else None

    @staticmethod
    def _find_verified_contact_for_store_customer(
        contacts: list[CustomerContact], customer_id: str | None
    ) -> CustomerContact | None:
        matches = [
            c
            for c in contacts
            if customer_id and c.identity_verified and c.customer_id == customer_id
        ]
        if len(matches) > 1:
            raise DataCollectionError("Shopify customer matches multiple verified contacts")
        return matches[0] if matches else None

    def _is_event_customer_erased(
        self, contact_id=None, phone_fingerprint=None, customer_id=None
    ) -> bool:
        keys = {phone_fingerprint} if phone_fingerprint else set()
        for value in (contact_id, customer_id):
            if value:
                keys.add(create_tenant_privacy_fingerprint(self.tenant.id, value))
        return any(
            self.repository.get_optional_tenant_record(self.tenant.id, "erasure", key)
            for key in keys
        )

    def _was_event_already_processed(self, identifier: str) -> bool:
        return (
            self.repository.get_optional_tenant_record(self.tenant.id, "event_dedupe", identifier)
            is not None
        )

    def _record_event_processing_fingerprint(self, identifier: str, kind: str, now: datetime):
        self.repository.save_tenant_record(
            self.tenant.id,
            "event_dedupe",
            identifier,
            {"id": identifier, "kind": kind, "at": now.isoformat()},
        )

    @staticmethod
    def _validate_event_timestamp(occurred: datetime, now: datetime):
        if now.tzinfo is None or occurred > now + timedelta(minutes=5):
            raise DataCollectionError("Webhook event timestamp is in the future or clock is naive")

    @staticmethod
    def _parse_shopify_event_timestamp(value, fallback: datetime) -> datetime:
        if value is None:
            return fallback
        try:
            timestamp = datetime.fromisoformat(str(value))
            if timestamp.tzinfo is None:
                raise ValueError("naive")
            return timestamp
        except (TypeError, ValueError):
            raise DataCollectionError("Invalid source event timestamp") from None
