"""Immutable content and approvals: review identity includes every publication input."""

from datetime import datetime
from hashlib import sha256
from typing import Literal

from pydantic import Field, field_validator

from .marketing_evidence_models import EvidenceModel, ProductCatalogRecord


class PinContentDraft(EvidenceModel):
    tenant_id: str = Field(pattern=r"^[a-zA-Z0-9_-]{1,80}$")
    draft_id: str = Field(pattern=r"^[a-zA-Z0-9_-]{1,100}$")
    product_id: str
    product_fingerprint: str
    title: str = Field(min_length=1, max_length=100)
    description: str = Field(min_length=1, max_length=500)
    alt_text: str = Field(min_length=1, max_length=500)
    board_id: str = Field(pattern=r"^[0-9]{1,30}$")
    image_url: str
    destination_url: str
    creative_theme: str
    generated_at: datetime

    @field_validator("image_url", "destination_url")
    @classmethod
    def require_verified_public_url_shape(cls, value):
        return ProductCatalogRecord.require_public_https_url(value)

    @field_validator("generated_at")
    @classmethod
    def require_aware_generation_time(cls, value):
        if value.utcoffset() is None:
            raise ValueError("Draft generation time needs a timezone")
        return value

    def calculate_content_fingerprint(self) -> str:
        return sha256(self.model_dump_json().encode()).hexdigest()


class SelectedPinApproval(EvidenceModel):
    tenant_id: str = Field(pattern=r"^[a-zA-Z0-9_-]{1,80}$")
    draft: PinContentDraft
    approved_by: str = Field(min_length=1, max_length=120)
    approved_at: datetime
    publish_at: datetime
    expires_at: datetime
    account_id: str
    configuration_fingerprint: str
    mode: Literal["dry_run", "live"]

    @field_validator("approved_by")
    @classmethod
    def require_named_approver(cls, value):
        if not value.strip():
            raise ValueError("A named authorized approver is required")
        return value.strip()

    @field_validator("approved_at", "publish_at", "expires_at")
    @classmethod
    def require_aware_timestamp(cls, value):
        if value.utcoffset() is None:
            raise ValueError("Approval times require timezone offsets")
        return value

    def calculate_approval_fingerprint(self) -> str:
        return sha256(self.model_dump_json().encode()).hexdigest()


class PublishingJobRecord(EvidenceModel):
    tenant_id: str = Field(pattern=r"^[a-zA-Z0-9_-]{1,80}$")
    job_id: str
    approval: SelectedPinApproval
    approval_fingerprint: str
    status: str
    attempts: int = 0
    provider_pin_id: str | None = None
    outcome_detail: str | None = None


class PublicationReceipt(EvidenceModel):
    status: Literal["published", "dry_run"]
    provider_pin_id: str | None = None


class UncertainPublicationError(RuntimeError):
    """Pinterest may have accepted the submission. Do not retry automatically."""


class RateLimitedPublicationError(RuntimeError):
    """Explicit 429 before acceptance is safely retryable after a delay."""
