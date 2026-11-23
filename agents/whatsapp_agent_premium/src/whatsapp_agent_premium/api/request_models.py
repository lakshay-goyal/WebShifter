"""Request models."""

from __future__ import annotations

from decimal import Decimal
from typing import Literal

from pydantic import Field

from whatsapp_agent_premium.data_models.time_windows import TimeWindow
from whatsapp_agent_premium.data_models.validated_model_base import ValidatedDataModel


class GeneratePerformanceReviewRequest(ValidatedDataModel):
    """HTTP input identifying the cadence and exact reporting time window."""

    cadence: Literal["daily", "weekly", "monthly"]
    window: TimeWindow


class ApproveMarketingCampaignRequest(ValidatedDataModel):
    """Operator approval identifying the reviewed content fingerprint and reviewer label."""

    digest: str = Field(min_length=64, max_length=64)
    reviewer: str = Field(min_length=1, max_length=100)


class ChangeMessagingPauseRequest(ValidatedDataModel):
    """HTTP input to pause or resume managed message submission."""

    paused: bool


class ChangeHumanHandoffRequest(ValidatedDataModel):
    """HTTP input to switch a contact between human control and managed automation."""

    active: bool


class SendRequestedServiceReplyRequest(ValidatedDataModel):
    """Explicit service reply content, stable retry identity and approved maximum cost."""

    text: str = Field(min_length=1, max_length=4096)
    idempotency_key: str = Field(min_length=1, max_length=128, pattern=r"^[a-zA-Z0-9_-]+$")
    max_cost: Decimal = Field(gt=0)


class RecommendCatalogProductsRequest(ValidatedDataModel):
    """Customer product question and optional explicit price/currency limits."""

    query: str = Field(min_length=1, max_length=1000)
    currency: str | None = None
    max_price: Decimal | None = Field(default=None, ge=0)


class TriageCustomerSupportRequest(ValidatedDataModel):
    """Support question and optional order ID scoped to an existing contact."""

    contact_id: str
    query: str = Field(min_length=1, max_length=1000)
    order_id: str | None = None


class QualifySalesLeadRequest(ValidatedDataModel):
    """Supplied buying-interest fields or text from which buying details can be extracted."""

    fields: dict = Field(default_factory=dict)
    query: str | None = Field(default=None, max_length=1000)


class DraftVerifiedProductTemplateRequest(ValidatedDataModel):
    """Names available products whose verified facts may be included in a draft template."""

    name: str
    language: str
    product_ids: list[str] = Field(min_length=1, max_length=10)


class CreateCampaignExperimentRequest(ValidatedDataModel):
    """The experiment audience, fixed observation window and minimum sample size."""

    id: str = Field(pattern=r"^[a-zA-Z0-9_-]{1,100}$")
    contact_ids: list[str] = Field(min_length=1, max_length=10000)
    window: TimeWindow
    min_sample: int = Field(default=100, ge=30)
