"""Structured planning, content and deliverable contracts."""

from datetime import datetime
from typing import Literal

from pydantic import Field, model_validator

from pinterest_agent.domain_models.merchant_catalog_models import StrictRecord

CreativeFormat = Literal["product", "lifestyle", "educational", "collection", "promotional"]
# "source" publishes the merchant photograph; other variants are rendered 1000x1500 creatives.
CreativeVariant = Literal["source", "pad", "pad_title", "crop"]
PublicationState = Literal[
    "draft",
    "approved",
    "running",
    "dry_run",
    "published",
    "rejected",
    "uncertain",
    "rate_limited",
    "expired",
    "stale",
]


class ProductCreativeSelection(StrictRecord):
    product_id: str
    keyword: str
    creative_format: CreativeFormat = "product"
    verified_fact_keys: list[str] = Field(default_factory=list, max_length=3)


class StructuredCreativeSelections(StrictRecord):
    selections: list[ProductCreativeSelection] = Field(max_length=50)


class QualityFinding(StrictRecord):
    code: str
    severity: Literal["blocking", "warning", "information"]
    message: str
    product_id: str | None = None


class BoardPlan(StrictRecord):
    category: str
    title: str
    description: str
    keyword_sources: list[str]
    existing_board_id: str | None = None


class SetupTask(StrictRecord):
    task_id: str
    title: str
    instructions: str
    status: Literal["verified", "pending", "unavailable"]
    evidence_reference: str | None = None


class PinDraft(StrictRecord):
    pin_id: str = Field(pattern=r"^[a-f0-9]{24}$")
    tenant_id: str
    product_id: str
    product_digest: str
    title: str = Field(min_length=1, max_length=100)
    description: str = Field(min_length=1, max_length=500)
    alt_text: str = Field(min_length=1, max_length=500)
    image_url: str
    destination_url: str
    board_category: str
    board_id: str | None = None
    creative_format: CreativeFormat
    selected_keyword: str = Field(min_length=1, max_length=90)
    selected_fact_keys: list[str] = Field(default_factory=list, max_length=3)
    editable_template_path: str
    image_width: int
    image_height: int
    provenance: list[str]
    creative_variant: CreativeVariant = "source"
    creative_path: str | None = None
    creative_sha256: str | None = Field(default=None, pattern=r"^[a-f0-9]{64}$")
    copy_locale: str = Field(default="en", pattern=r"^[a-z]{2}(-[A-Z]{2})?$")

    @model_validator(mode="after")
    def validate_creative_reference(self):
        if self.creative_variant == "source":
            if self.creative_path or self.creative_sha256:
                raise ValueError("Source-photo Pins cannot reference a rendered creative")
        elif not self.creative_path or not self.creative_sha256:
            raise ValueError("Rendered creative Pins require a creative path and digest")
        elif (self.image_width, self.image_height) != (1000, 1500):
            raise ValueError("Rendered creatives must be 1000x1500")
        return self


class LaunchDeliverables(StrictRecord):
    tenant_id: str
    generated_at: datetime
    intelligence_mode: str
    findings: list[QualityFinding]
    setup_tasks: list[SetupTask]
    boards: list[BoardPlan]
    pin_drafts: list[PinDraft]
    seasonal_calendar: list[dict]
    baseline: dict
    additional_feature_results: dict = Field(default_factory=dict)


class PinPublicationApproval(StrictRecord):
    tenant_id: str
    pin_id: str
    draft_digest: str
    merchant_digest: str
    publication_policy_digest: str
    mode: Literal["dry_run", "live"]
    selected_by: str = Field(min_length=1, max_length=120)
    selected_at: datetime
    scheduled_at: datetime
    expires_at: datetime

    @model_validator(mode="after")
    def validate_publication_window(self):
        for value in (self.selected_at, self.scheduled_at, self.expires_at):
            if value.tzinfo is None:
                raise ValueError("Publication times require a timezone")
        if self.expires_at <= max(self.selected_at, self.scheduled_at):
            raise ValueError("Approval expiry must follow selection and schedule")
        return self


class PublicationOutcome(StrictRecord):
    status: Literal[
        "dry_run", "published", "rejected", "uncertain", "rate_limited", "expired", "stale"
    ]
    provider_pin_id: str | None = None
    message: str
    retry_after_seconds: int | None = Field(default=None, ge=0, le=86400)
    next_attempt_at: datetime | None = None


class LivePinActionOutcome(StrictRecord):
    status: Literal["dry_run", "applied", "rejected", "uncertain", "rate_limited"]
    message: str
    retry_after_seconds: int | None = Field(default=None, ge=0, le=86400)
