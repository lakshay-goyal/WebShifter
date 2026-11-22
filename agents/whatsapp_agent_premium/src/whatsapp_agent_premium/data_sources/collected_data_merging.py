"""Collected data merging."""

from __future__ import annotations

from whatsapp_agent_premium.data_models.application_exceptions import (
    DataCollectionError,
)
from whatsapp_agent_premium.data_models.collected_client_data import CollectedClientData
from whatsapp_agent_premium.data_models.commerce_records import CustomerContact


class CollectedClientDataMerger:
    """Avoid accidental last-source-wins data loss and permission escalation."""

    def merge_collected_client_data(
        self, snapshots: list[CollectedClientData], tenant_id: str
    ) -> CollectedClientData:
        if not snapshots:
            raise DataCollectionError("At least one source is required")
        if any(s.tenant_id != tenant_id for s in snapshots):
            raise DataCollectionError("Composite source tenant mismatch")
        values = {}
        for name in ("contacts", "products", "orders", "messages", "interactions", "events"):
            records = {}
            for snapshot in snapshots:
                for item in getattr(snapshot, name):
                    previous = records.get(item.id)
                    if previous is not None and previous != item:
                        if name == "contacts":
                            item = self._merge_contact_identity_and_consent(previous, item)
                        else:
                            raise DataCollectionError(f"Conflicting {name} record: {item.id}")
                    records[item.id] = item
            values[name] = list(records.values())
        # Authenticated account-code links may supply destination country only
        # when the commerce account records exactly the same phone. Identity and
        # consent remain separate; a billing country never grants permission.
        for contact in values["contacts"]:
            if (
                contact.identity_verified
                and contact.customer_id
                and not contact.country
                and contact.phone
            ):
                import re

                phone = re.sub(r"\D", "", contact.phone)
                countries = {
                    candidate.country
                    for candidate in values["contacts"]
                    if candidate.customer_id == contact.customer_id
                    and candidate.country
                    and re.sub(r"\D", "", candidate.phone or "") == phone
                }
                if len(countries) == 1:
                    contact.country = countries.pop()
        capabilities = {}
        for snapshot in snapshots:
            for key, enabled in snapshot.capabilities.items():
                if key not in capabilities or enabled is True:
                    capabilities[key] = enabled
        return CollectedClientData(
            tenant_id=tenant_id,
            collected_at=min(s.collected_at for s in snapshots),
            capabilities=capabilities,
            warnings=list(dict.fromkeys(w for s in snapshots for w in s.warnings)),
            **values,
        )

    def _merge_contact_identity_and_consent(
        self, previous: CustomerContact, current: CustomerContact
    ) -> CustomerContact:
        data = previous.model_dump()
        for key in ("phone", "country", "customer_id"):
            old, new = data[key], getattr(current, key)
            if old and new and old != new:
                raise DataCollectionError(f"Conflicting contact {key}: {current.id}")
            data[key] = old or new
        data["human_active"] = previous.human_active or current.human_active
        data["identity_verified"] = previous.identity_verified or current.identity_verified
        dates = [d for d in (previous.last_inbound_at, current.last_inbound_at) if d]
        data["last_inbound_at"] = max(dates) if dates else None
        # A revocation cannot be erased by an undated or older opt-in.
        known = [c for c in (previous, current) if c.marketing_consent != "unknown"]
        if known:

            def consent_order(contact):
                timestamp = contact.consent_at.timestamp() if contact.consent_at else 0
                return (timestamp, contact.marketing_consent == "revoked")

            consent = max(known, key=consent_order)
            data.update(
                marketing_consent=consent.marketing_consent,
                consent_at=consent.consent_at,
                consent_evidence=consent.consent_evidence,
            )
            # Conflicting preferences are not guessed from source order.
        for key, value in current.preferences.items():
            if key in data["preferences"] and data["preferences"][key] != value:
                raise DataCollectionError(f"Conflicting contact preference: {current.id}")
            data["preferences"][key] = value
        return CustomerContact.model_validate(data)
