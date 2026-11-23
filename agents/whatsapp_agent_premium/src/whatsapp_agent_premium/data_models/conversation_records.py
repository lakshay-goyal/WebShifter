"""Conversation records."""

from __future__ import annotations

from decimal import Decimal
from typing import Any, Literal

from pydantic import AwareDatetime, Field

from whatsapp_agent_premium.data_models.validated_model_base import ValidatedDataModel


class ConversationMessage(ValidatedDataModel):
    """One observed inbound or outbound message and its delivery evidence."""

    id: str
    contact_id: str
    occurred_at: AwareDatetime
    direction: Literal["inbound", "outbound"]
    actor: str = "bot"
    status: str = "unknown"
    campaign_id: str | None = None
    provider_id: str | None = None
    body_redacted: str | None = None
    delivered_at: AwareDatetime | None = None
    read_at: AwareDatetime | None = None
    replied_at: AwareDatetime | None = None
    clicked_at: AwareDatetime | None = None
    cost: Decimal | None = Field(default=None, ge=0)
    currency: str | None = None


class ConversationInteraction(ValidatedDataModel):
    """An observed menu choice or conversation transition tied to a workflow version."""

    id: str
    contact_id: str
    occurred_at: AwareDatetime
    kind: str
    option_id: str | None = None
    option_label: str | None = None
    from_node: str | None = None
    to_node: str | None = None
    workflow_version: str | None = None
    accepted: bool | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)


class CustomerActivityEvent(ValidatedDataModel):
    """A canonical store or messaging event; event data never grants permission to send."""

    id: str
    kind: str
    occurred_at: AwareDatetime
    contact_id: str | None = None
    customer_id: str | None = None
    product_ids: list[str] = Field(default_factory=list)
    checkout_token: str | None = None
    data: dict[str, Any] = Field(default_factory=dict)
