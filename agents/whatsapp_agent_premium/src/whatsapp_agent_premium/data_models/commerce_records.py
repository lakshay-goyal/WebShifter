"""Commerce records."""

from __future__ import annotations

from decimal import Decimal
from typing import Any, Literal

from pydantic import AwareDatetime, Field

from whatsapp_agent_premium.data_models.validated_model_base import ValidatedDataModel


class CustomerContact(ValidatedDataModel):
    """A WhatsApp contact with separate consent, verified identity and human-handoff state."""

    id: str
    phone: str | None = None
    country: str | None = None
    customer_id: str | None = None
    identity_verified: bool = False
    marketing_consent: Literal["granted", "revoked", "unknown"] = "unknown"
    consent_at: AwareDatetime | None = None
    consent_evidence: str | None = None
    last_inbound_at: AwareDatetime | None = None
    human_active: bool = False
    preferences: dict[str, Any] = Field(default_factory=dict)


class CatalogProduct(ValidatedDataModel):
    """Verified product facts, price, currency and availability from the client catalog."""

    id: str
    title: str
    price: Decimal = Field(ge=0)
    currency: str
    available: bool
    url: str | None = None
    category: str | None = None
    facts: dict[str, str] = Field(default_factory=dict)


class CustomerOrder(ValidatedDataModel):
    """An observed store order used for reporting and verified customer support."""

    id: str
    customer_id: str
    created_at: AwareDatetime
    total: Decimal = Field(ge=0)
    refunded: Decimal = Field(default=Decimal(0), ge=0)
    currency: str
    product_ids: list[str] = Field(default_factory=list)
    checkout_token: str | None = None
    campaign_id: str | None = None
    status: str = "paid"
