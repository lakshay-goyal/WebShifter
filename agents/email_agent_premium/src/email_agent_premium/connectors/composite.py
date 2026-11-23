"""Combine platform records and authenticated/exported email interaction records."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from ..domain import Customer, Snapshot
from ..ports import SnapshotSource
from .http import SourceError


class CompositeSnapshotSource:
    """Merge by stable tenant-local IDs, never by an unverified email join."""

    def __init__(self, sources: list[SnapshotSource]) -> None:
        if not sources:
            raise SourceError("At least one source is required")
        self.sources = sources

    def collect(self, tenant_id: str, since: datetime, until: datetime) -> Snapshot:
        snapshots = [source.collect(tenant_id, since, until) for source in self.sources]
        if any(s.tenant_id != tenant_id for s in snapshots):
            raise SourceError("A source returned data for a different tenant")
        customers: dict[str, Customer] = {}
        warnings: list[str] = []
        for snapshot in snapshots:
            warnings.extend(snapshot.warnings)
            for incoming in snapshot.customers:
                existing = customers.get(incoming.id)
                customers[incoming.id] = (
                    self._merge_customer(existing, incoming, warnings) if existing else incoming
                )
        coverage: dict[str, bool] = {}
        for snapshot in snapshots:
            for key, complete in snapshot.coverage.items():
                coverage[key] = coverage.get(key, False) or complete
        merged = {
            name: self._merge_records(snapshots, name, key, warnings)
            for name, key in [
                ("orders", "id"),
                ("messages", "id"),
                ("events", "id"),
                ("products", "id"),
                ("workflows", "workflow_id"),
            ]
        }
        return Snapshot(
            tenant_id=tenant_id,
            # A recently fetched catalog cannot make an old consent export fresh.
            collected_at=min(s.collected_at for s in snapshots),
            customers=list(customers.values()),
            coverage=coverage,
            warnings=list(dict.fromkeys(warnings)),
            source=" + ".join(dict.fromkeys(s.source for s in snapshots)),
            **merged,
        )

    @staticmethod
    def _merge_customer(existing: Customer, incoming: Customer, warnings: list[str]) -> Customer:
        result = existing.model_copy(deep=True)
        if existing.email and incoming.email and existing.email.lower() != incoming.email.lower():
            result.suppressed = True
            warnings.append(
                "Conflicting customer email identities suppressed; operator review needed"
            )
        elif not result.email:
            result.email = incoming.email
        if not result.first_name:
            result.first_name = incoming.first_name
        result.suppressed = result.suppressed or incoming.suppressed
        old_time, new_time = existing.consent_updated_at, incoming.consent_updated_at
        if incoming.marketing_consent is False and new_time is None:
            # An undated denial must never be discarded in favor of an old grant.
            result.marketing_consent = False
            result.consent_updated_at = None
        elif existing.marketing_consent is False and old_time is None:
            # Without a dated withdrawal we cannot establish that a later grant wins.
            result.marketing_consent = False
            result.consent_updated_at = None
        elif new_time and (old_time is None or new_time > old_time):
            # A dated opt-in can supersede an older opt-out, but cannot clear suppression.
            result.marketing_consent = incoming.marketing_consent
            result.consent_updated_at = new_time
        elif old_time is None or old_time == new_time:
            values = (existing.marketing_consent, incoming.marketing_consent)
            result.marketing_consent = (
                False if False in values else (True if all(v is True for v in values) else None)
            )
        result.traits = {**incoming.traits, **existing.traits}
        return result

    @staticmethod
    def _merge_records(
        snapshots: list[Snapshot], name: str, key: str, warnings: list[str]
    ) -> list[Any]:
        records: dict[str, Any] = {}
        for snapshot in snapshots:
            for record in getattr(snapshot, name):
                identifier = getattr(record, key)
                existing = records.get(identifier)
                if existing is not None and existing != record:
                    if name == "products":
                        # Conflicting product state must not lead to a recommendation/send.
                        records[identifier] = existing.model_copy(update={"available": False})
                        warnings.append("Conflicting catalog records marked unavailable")
                        continue
                    raise SourceError(f"Conflicting duplicate {name} IDs; reconcile exports first")
                records[identifier] = record
        return list(records.values())
