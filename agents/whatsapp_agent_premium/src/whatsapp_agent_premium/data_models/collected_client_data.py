"""Collected client data."""

from __future__ import annotations

from pydantic import AwareDatetime, Field

from whatsapp_agent_premium.data_models.commerce_records import (
    CatalogProduct,
    CustomerContact,
    CustomerOrder,
)
from whatsapp_agent_premium.data_models.conversation_records import (
    ConversationInteraction,
    ConversationMessage,
    CustomerActivityEvent,
)
from whatsapp_agent_premium.data_models.time_windows import get_current_utc_time
from whatsapp_agent_premium.data_models.validated_model_base import ValidatedDataModel


class CollectedClientData(ValidatedDataModel):
    """A tenant-scoped collection of commerce and conversation records with freshness and coverage."""

    tenant_id: str
    collected_at: AwareDatetime = Field(default_factory=get_current_utc_time)
    contacts: list[CustomerContact] = Field(default_factory=list)
    products: list[CatalogProduct] = Field(default_factory=list)
    orders: list[CustomerOrder] = Field(default_factory=list)
    messages: list[ConversationMessage] = Field(default_factory=list)
    interactions: list[ConversationInteraction] = Field(default_factory=list)
    events: list[CustomerActivityEvent] = Field(default_factory=list)
    capabilities: dict[str, bool | None] = Field(default_factory=dict)
    warnings: list[str] = Field(default_factory=list)
