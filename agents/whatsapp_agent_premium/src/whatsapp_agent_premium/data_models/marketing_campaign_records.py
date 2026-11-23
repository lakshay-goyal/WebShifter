"""Marketing campaign records."""

from __future__ import annotations

from decimal import Decimal
from typing import Literal

from pydantic import AwareDatetime, Field, model_validator

from whatsapp_agent_premium.data_models.validated_model_base import ValidatedDataModel


class WhatsAppMessageTemplate(ValidatedDataModel):
    """A named template and its account, language, category and observed provider approval."""

    name: str
    language: str
    category: str
    status: str
    body: str
    parameter_count: int = Field(default=0, ge=0, le=20)
    waba_id: str
    quality: str | None = None


class OutboundMarketingCampaign(ValidatedDataModel):
    """The exact reviewed audience, template parameters, schedule and cost ceiling."""

    id: str
    tenant_id: str
    objective: str
    template_name: str
    language: str
    category: Literal["MARKETING"] = "MARKETING"
    contact_ids: list[str] = Field(min_length=1, max_length=1000)
    parameters: dict[str, list[str]] = Field(default_factory=dict)
    product_ids: list[str] = Field(default_factory=list)
    checkout_token: str | None = None
    scheduled_at: AwareDatetime
    expires_at: AwareDatetime
    max_cost_per_message: Decimal = Field(gt=0)
    currency: str
    experiment_id: str | None = None
    experiment_group: Literal["control", "variant"] | None = None

    @model_validator(mode="after")
    def validate_schedule_and_unique_audience(self):
        if self.expires_at <= self.scheduled_at:
            raise ValueError("Campaign expiry must follow schedule")
        if len(set(self.contact_ids)) != len(self.contact_ids):
            raise ValueError("Campaign audience contains duplicates")
        return self


class WhatsAppMessageSubmission(ValidatedDataModel):
    """One concrete template or service-text request passed to a delivery client."""

    id: str
    tenant_id: str
    contact_id: str
    phone: str
    campaign_id: str | None = None
    kind: Literal["template", "text"] = "template"
    template_name: str | None = None
    language: str | None = None
    parameters: list[str] = Field(default_factory=list)
    text: str | None = None


class WhatsAppSubmissionResult(ValidatedDataModel):
    """A submission outcome; submitted does not mean delivered or read."""

    status: Literal["submitted", "rejected", "uncertain", "dry_run"]
    provider_id: str | None = None
    reason: str | None = None


class MessageSendPermission(ValidatedDataModel):
    """A deterministic allow/deny decision with the reasons for any rejection."""

    allowed: bool
    reasons: list[str] = Field(default_factory=list)
