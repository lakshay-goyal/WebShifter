"""Customer data protection."""

from __future__ import annotations

import hashlib
from datetime import datetime, timedelta

from whatsapp_agent_premium.data_models.application_exceptions import DataCollectionError
from whatsapp_agent_premium.data_models.collected_client_data import CollectedClientData
from whatsapp_agent_premium.data_models.commerce_records import CustomerContact
from whatsapp_agent_premium.data_models.conversation_records import (
    ConversationMessage,
    CustomerActivityEvent,
)
from whatsapp_agent_premium.data_models.service_interfaces import ClientDataSource
from whatsapp_agent_premium.data_models.time_windows import TimeWindow, get_current_utc_time
from whatsapp_agent_premium.persistence.tenant_repository_contract import TenantRecordRepository


def create_tenant_privacy_fingerprint(tenant_id: str, value: str) -> str:
    return hashlib.sha256(f"{tenant_id}:{value}".encode()).hexdigest()


def normalize_phone_number_digits(phone: str) -> str:
    return "".join(char for char in phone if char.isdigit())


class CustomerDataCollectionAndPrivacyService:
    """Collect data while preserving consent suppression, human handoff, erasure and retention."""

    def __init__(
        self, source: ClientDataSource, repository: TenantRecordRepository, retention_days=None
    ):
        self.source = source
        self.repository = repository
        self.retention_days = retention_days

    def is_contact_marketing_suppressed(self, tenant_id: str, contact: CustomerContact) -> bool:
        """Check both contact and phone fingerprints against durable marketing suppression."""
        keys = {create_tenant_privacy_fingerprint(tenant_id, contact.id)}
        if contact.phone:
            keys.add(
                create_tenant_privacy_fingerprint(
                    tenant_id, normalize_phone_number_digits(contact.phone)
                )
            )
        return any(
            item["id"] in keys
            for item in self.repository.list_tenant_records(tenant_id, "suppression")
        )

    def is_contact_erased(self, tenant_id: str, contact: CustomerContact) -> bool:
        """Check whether a permanent privacy tombstone prevents this contact from being recreated."""
        values = [contact.id] + (
            [normalize_phone_number_digits(contact.phone)] if contact.phone else []
        )
        return any(
            self.repository.get_optional_tenant_record(
                tenant_id, "erasure", create_tenant_privacy_fingerprint(tenant_id, value)
            )
            for value in values
        )

    def suppress_contact_marketing(self, tenant_id, contact_id, reason, now, phone=None):
        """Persist an opt-out overlay that cannot be undone by stale source imports."""
        for value in [contact_id] + ([normalize_phone_number_digits(phone)] if phone else []):
            key = create_tenant_privacy_fingerprint(tenant_id, value)
            self.repository.save_tenant_record(
                tenant_id, "suppression", key, {"id": key, "at": now.isoformat(), "reason": reason}
            )

    def apply_latest_contact_safety_updates(
        self, tenant_id: str, contact: CustomerContact
    ) -> CustomerContact:
        """Apply the latest persisted inbound-message time and human-handoff state to a contact copy."""
        contact = contact.model_copy(deep=True)
        keys = {create_tenant_privacy_fingerprint(tenant_id, contact.id)}
        if contact.phone:
            keys.add(
                create_tenant_privacy_fingerprint(
                    tenant_id, normalize_phone_number_digits(contact.phone)
                )
            )
        for patch in self.repository.list_tenant_records(tenant_id, "contact_patch"):
            if patch["id"] in keys:
                if "human_active" in patch:
                    contact.human_active = patch["human_active"]
                if patch.get("last_inbound_at"):
                    at = datetime.fromisoformat(patch["last_inbound_at"])
                    if not contact.last_inbound_at or at > contact.last_inbound_at:
                        contact.last_inbound_at = at
        return contact

    def collect_client_data(self, tenant_id: str, window: TimeWindow) -> CollectedClientData:
        """Return tenant-scoped client records for the requested period; do not send messages."""
        snapshot = self.source.collect_client_data(tenant_id, window)
        if snapshot.tenant_id != tenant_id:
            raise DataCollectionError("Source tenant mismatch")
        with self.repository.tenant_transaction(tenant_id):
            return self._apply_privacy_retention_and_event_overlays(tenant_id, snapshot)

    def _apply_privacy_retention_and_event_overlays(
        self, tenant_id: str, snapshot: CollectedClientData
    ) -> CollectedClientData:
        if self.retention_days:
            cutoff = get_current_utc_time() - timedelta(days=self.retention_days)
            snapshot.messages = [m for m in snapshot.messages if m.occurred_at >= cutoff]
            snapshot.interactions = [i for i in snapshot.interactions if i.occurred_at >= cutoff]
            snapshot.events = [e for e in snapshot.events if e.occurred_at >= cutoff]
            snapshot.orders = [o for o in snapshot.orders if o.created_at >= cutoff]
        erased = {item["id"] for item in self.repository.list_tenant_records(tenant_id, "erasure")}
        excluded_contacts = set()
        excluded_customers = set()
        contacts = []
        patches = self.repository.list_tenant_records(tenant_id, "contact_patch")
        for contact in snapshot.contacts:
            keys = {create_tenant_privacy_fingerprint(tenant_id, contact.id)}
            if contact.phone:
                keys.add(
                    create_tenant_privacy_fingerprint(
                        tenant_id, normalize_phone_number_digits(contact.phone)
                    )
                )
            if keys & erased:
                excluded_contacts.add(contact.id)
                if contact.customer_id:
                    excluded_customers.add(contact.customer_id)
                continue
            if (
                contact.customer_id
                and create_tenant_privacy_fingerprint(tenant_id, contact.customer_id) in erased
            ):
                excluded_contacts.add(contact.id)
                excluded_customers.add(contact.customer_id)
                continue
            for patch in patches:
                if patch["id"] in keys:
                    if patch.get("last_inbound_at"):
                        last = datetime.fromisoformat(patch["last_inbound_at"])
                        if not contact.last_inbound_at or last > contact.last_inbound_at:
                            contact.last_inbound_at = last
                    if "human_active" in patch:
                        contact.human_active = patch["human_active"]
            if self.is_contact_marketing_suppressed(tenant_id, contact):
                contact.marketing_consent = "revoked"
            contacts.append(contact)
        snapshot.contacts = contacts
        snapshot.orders = [
            o
            for o in snapshot.orders
            if o.customer_id not in excluded_customers
            and create_tenant_privacy_fingerprint(tenant_id, o.customer_id) not in erased
        ]
        snapshot.messages = [
            m
            for m in snapshot.messages
            if m.contact_id not in excluded_contacts
            and create_tenant_privacy_fingerprint(tenant_id, m.contact_id) not in erased
        ]
        snapshot.interactions = [
            i
            for i in snapshot.interactions
            if i.contact_id not in excluded_contacts
            and create_tenant_privacy_fingerprint(tenant_id, i.contact_id) not in erased
        ]
        snapshot.events = [
            e
            for e in snapshot.events
            if e.contact_id not in excluded_contacts
            and e.customer_id not in excluded_customers
            and (
                not e.contact_id
                or create_tenant_privacy_fingerprint(tenant_id, e.contact_id) not in erased
            )
            and (
                not e.customer_id
                or create_tenant_privacy_fingerprint(tenant_id, e.customer_id) not in erased
            )
        ]
        # Provider callbacks and managed outbox telemetry join the same canonical view.
        known_messages = {m.id: m for m in snapshot.messages}
        for data in self.repository.list_tenant_records(tenant_id, "managed_message"):
            message = ConversationMessage.model_validate(data)
            if self.retention_days and message.occurred_at < cutoff:
                continue
            if (
                message.contact_id not in excluded_contacts
                and create_tenant_privacy_fingerprint(tenant_id, message.contact_id) not in erased
            ):
                for source_id, existing in list(known_messages.items()):
                    if message.provider_id and existing.provider_id == message.provider_id:
                        # One provider message counts once even if exported under
                        # a plugin ID and a managed outbox ID.
                        message.delivered_at = message.delivered_at or existing.delivered_at
                        message.read_at = message.read_at or existing.read_at
                        message.replied_at = message.replied_at or existing.replied_at
                        message.clicked_at = message.clicked_at or existing.clicked_at
                        message.cost = message.cost if message.cost is not None else existing.cost
                        message.currency = message.currency or existing.currency
                        del known_messages[source_id]
                known_messages[message.id] = message
        snapshot.messages = list(known_messages.values())
        known_events = {e.id: e for e in snapshot.events}
        for data in self.repository.list_tenant_records(tenant_id, "event"):
            event = CustomerActivityEvent.model_validate(data)
            if self.retention_days and event.occurred_at < cutoff:
                continue
            if event.contact_id not in excluded_contacts:
                known_events[event.id] = event
        snapshot.events = list(known_events.values())
        self.repository.save_tenant_record(
            tenant_id, "snapshot", "latest", snapshot.model_dump(mode="json")
        )
        return snapshot

    def erase_contact_and_dependent_records(self, tenant_id: str, contact_id: str, now: datetime):
        """Erase local records and save tombstones that prevent late callbacks and imports from restoring them."""
        with self.repository.tenant_transaction(tenant_id):
            latest = self.repository.get_optional_tenant_record(tenant_id, "snapshot", "latest")
            snapshot = (
                CollectedClientData.model_validate(latest)
                if latest
                else CollectedClientData(tenant_id=tenant_id)
            )
            contact = next((c for c in snapshot.contacts if c.id == contact_id), None)
            values = [contact_id]
            if contact and contact.phone:
                values.append(normalize_phone_number_digits(contact.phone))
            if contact and contact.identity_verified and contact.customer_id:
                values.append(contact.customer_id)
            for value in values:
                key = create_tenant_privacy_fingerprint(tenant_id, value)
                self.repository.save_tenant_record(
                    tenant_id, "erasure", key, {"id": key, "at": now.isoformat()}
                )
            self.suppress_contact_marketing(
                tenant_id, contact_id, "erased", now, contact.phone if contact else None
            )
            snapshot.contacts = [c for c in snapshot.contacts if c.id != contact_id]
            snapshot.messages = [m for m in snapshot.messages if m.contact_id != contact_id]
            snapshot.interactions = [i for i in snapshot.interactions if i.contact_id != contact_id]
            snapshot.events = [
                e
                for e in snapshot.events
                if e.contact_id != contact_id
                and (not contact or e.customer_id != contact.customer_id)
            ]
            if contact and contact.customer_id:
                snapshot.orders = [
                    o for o in snapshot.orders if o.customer_id != contact.customer_id
                ]
            self.repository.save_tenant_record(
                tenant_id, "snapshot", "latest", snapshot.model_dump(mode="json")
            )
            for kind in (
                "event",
                "managed_message",
                "outbox",
                "contact_patch",
                "service_reply",
                "journey_brief",
            ):
                for item in self.repository.list_tenant_records(tenant_id, kind):
                    if (
                        item.get("contact_id") == contact_id
                        or contact_id in item.get("contact_ids", [])
                        or (
                            contact
                            and contact.customer_id
                            and item.get("customer_id") == contact.customer_id
                        )
                        or item["id"]
                        in {create_tenant_privacy_fingerprint(tenant_id, v) for v in values}
                    ):
                        self.repository.delete_tenant_record(tenant_id, kind, item["id"])
            for plan in self.repository.list_tenant_records(tenant_id, "experiment"):
                if contact_id in plan.get("assignments", {}):
                    del plan["assignments"][contact_id]
                    plan["status"] = "privacy_redacted"
                    self.repository.save_tenant_record(tenant_id, "experiment", plan["id"], plan)
            for item in self.repository.list_tenant_records(tenant_id, "campaign"):
                if contact_id in item["campaign"]["contact_ids"]:
                    self.repository.delete_tenant_record(tenant_id, "campaign", item["id"])
                    # Segments are identifiers, not necessary for retained aggregate reports.
            for report in self.repository.list_tenant_records(tenant_id, "report"):
                report["analysis"]["segments"] = {}
                self.repository.save_tenant_record(tenant_id, "report", report["id"], report)
