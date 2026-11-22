"""Authenticated provider feedback normalization and late receipt correlation."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any, ClassVar

from .domain import Event
from .ports import ApplicationRepository


class ProviderEventService:
    types: ClassVar[dict[str, str]] = {
        "email.sent": "sent",
        "email.delivered": "delivered",
        "email.delivery_delayed": "delayed",
        "email.failed": "failed",
        "email.bounced": "bounced",
        "email.complained": "complained",
        "email.opened": "opened",
        "email.clicked": "clicked",
    }

    def __init__(self, repository: ApplicationRepository):
        self.repository = repository

    def ingest(self, tenant_id: str, event_id: str, payload: dict[str, Any]) -> str:
        if self.repository.get(tenant_id, "tenant_erased", "active"):
            return "ignored_erased"
        kind = self.types.get(payload.get("type"))
        if not kind:
            return "ignored"
        data = payload.get("data", {})
        provider_id = data.get("email_id")
        if not isinstance(provider_id, str) or not provider_id:
            raise ValueError("provider event has no email_id")
        row = self.repository.correlate(tenant_id, provider_id)
        if not row:
            # A webhook may beat the provider response commit. Keep it for later reconciliation.
            # No raw address, body or arbitrary provider metadata is retained.
            self.repository.put(
                tenant_id,
                "unmatched_event",
                event_id,
                {
                    "type": payload["type"],
                    "created_at": payload.get("created_at"),
                    "data": {"email_id": provider_id},
                },
            )
            return "awaiting_correlation"
        occurred_at = datetime.fromisoformat(str(payload.get("created_at", "")))
        if occurred_at.tzinfo is None:
            raise ValueError("provider event time must include timezone")
        event = Event(
            id=f"resend:{event_id}",
            kind=kind,
            occurred_at=occurred_at,
            customer_id=row["customer_id"],
            message_id=row["id"],
            campaign_id=row["draft_id"],
            source="resend",
            properties={"provider_id": provider_id, "received_at": datetime.now(UTC).isoformat()},
        )
        return "recorded" if self.repository.record_event(tenant_id, event) else "duplicate"

    def reconcile(self, tenant_id: str) -> int:
        count = 0
        # Original webhook IDs are the record IDs; resolved records are marked so repeated
        # maintenance jobs neither recount nor lose provider deduplication identity.
        for identifier, payload in self.repository.list_items(tenant_id, "unmatched_event"):
            if payload.get("resolved"):
                continue
            outcome = self.ingest(tenant_id, identifier, payload)
            if outcome in {"recorded", "duplicate"}:
                payload["resolved"] = True
                self.repository.put(tenant_id, "unmatched_event", identifier, payload)
                count += 1
        return count
