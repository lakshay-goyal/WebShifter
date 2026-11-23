"""Collected data validation."""

from __future__ import annotations

from pydantic import ValidationError

from whatsapp_agent_premium.data_models.application_exceptions import (
    DataCollectionError,
)
from whatsapp_agent_premium.data_models.collected_client_data import CollectedClientData


class CollectedClientDataValidator:
    """Check canonical source records, stable identities and the expected tenant."""

    def validate_collected_client_data(
        self, payload, tenant_id: str, *, require_collected_at: bool = False
    ) -> CollectedClientData:
        try:
            if require_collected_at and "collected_at" not in payload:
                raise DataCollectionError(
                    "Source snapshot must supply its actual collected_at timestamp"
                )
            value = CollectedClientData.model_validate(payload)
        except (ValidationError, TypeError):
            raise DataCollectionError("Source data does not match the Snapshot contract") from None
        if value.tenant_id != tenant_id:
            raise DataCollectionError("Source tenant does not match requested tenant")
        for name in ("contacts", "products", "orders", "messages", "interactions", "events"):
            ids = [item.id for item in getattr(value, name)]
            if len(set(ids)) != len(ids):
                raise DataCollectionError(f"Duplicate {name} identifiers in source snapshot")
        return value
