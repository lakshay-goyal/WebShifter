"""Validated merchant evidence. Missing measurements are never silently zero."""

from datetime import UTC, datetime
from decimal import Decimal
from typing import Literal
from urllib.parse import urlparse

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class EvidenceModel(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class ProductCatalogRecord(EvidenceModel):
    product_id: str = Field(min_length=1, max_length=100)
    title: str = Field(min_length=1, max_length=90)
    category: str = Field(min_length=1, max_length=80)
    product_url: str
    image_url: str
    price: Decimal = Field(ge=0)
    currency: str = Field(pattern=r"^[A-Z]{3}$")
    stock_quantity: int | None = Field(default=None, ge=0)
    image_rights_verified: bool = False
    landing_page_verified_at: datetime | None = None
    image_width: int | None = Field(default=None, gt=0)
    image_height: int | None = Field(default=None, gt=0)

    @field_validator("product_url", "image_url")
    @classmethod
    def require_public_https_url(cls, value):
        import ipaddress

        parsed = urlparse(value)
        if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
            raise ValueError("Merchant URLs must use HTTPS without credentials")
        if parsed.port not in (None, 443):
            raise ValueError("Only standard HTTPS ports are supported")
        try:
            address = ipaddress.ip_address(parsed.hostname)
        except ValueError:
            if (
                parsed.hostname == "localhost"
                or parsed.hostname.endswith((".local", ".internal", ".localhost"))
                or "." not in parsed.hostname
            ):
                raise ValueError("Public merchant hostname required")
        else:
            if not address.is_global:
                raise ValueError("Private network URLs are forbidden")
        return value

    @field_validator("landing_page_verified_at")
    @classmethod
    def require_aware_optional_time(cls, value):
        if value is not None and value.utcoffset() is None:
            raise ValueError("Evidence times need timezone offsets")
        return value


class KeywordTrendEvidence(EvidenceModel):
    keyword: str = Field(min_length=1, max_length=120)
    category: str
    source: str = Field(min_length=1)
    observed_at: datetime | None = None
    relative_interest: float | None = Field(default=None, ge=0, le=100)
    seasonal_months: tuple[int, ...] = ()

    @field_validator("observed_at")
    @classmethod
    def require_aware_research_observation(cls, value):
        if value is not None and value.utcoffset() is None:
            raise ValueError("Keyword observation time requires a timezone")
        return value

    @field_validator("seasonal_months")
    @classmethod
    def require_calendar_months(cls, value):
        if any(month < 1 or month > 12 for month in value):
            raise ValueError("Seasonal months must be between 1 and 12")
        return value


class PinPerformanceEvidence(EvidenceModel):
    record_id: str
    pin_id: str
    product_id: str
    observed_at: datetime
    measurement_kind: Literal["daily_delta"] = "daily_delta"
    impressions: int | None = Field(default=None, ge=0)
    saves: int | None = Field(default=None, ge=0)
    outbound_clicks: int | None = Field(default=None, ge=0)
    sessions: int | None = Field(default=None, ge=0)
    add_to_carts: int | None = Field(default=None, ge=0)
    ad_spend: Decimal | None = Field(default=None, ge=0)
    currency: str | None = Field(default=None, pattern=r"^[A-Z]{3}$")

    @field_validator("observed_at")
    @classmethod
    def require_aware_time(cls, value):
        if value.utcoffset() is None:
            raise ValueError("Observation time needs timezone")
        utc = value.astimezone(UTC)
        if utc.hour or utc.minute or utc.second or utc.microsecond:
            raise ValueError(
                "Performance records must be UTC daily deltas at midnight, never cumulative snapshots"
            )
        return utc

    @model_validator(mode="after")
    def require_spend_currency(self):
        if self.ad_spend is not None and self.currency is None:
            raise ValueError("Measured spend needs currency")
        return self


class AttributedStoreOrderEvidence(EvidenceModel):
    order_id: str
    ordered_at: datetime
    revenue: Decimal = Field(ge=0)
    currency: str = Field(pattern=r"^[A-Z]{3}$")
    attribution_source: Literal["merchant_utm", "pinterest", "ga4"]
    attribution_window: str = Field(min_length=1)
    product_ids: tuple[str, ...] = ()

    @field_validator("ordered_at")
    @classmethod
    def require_aware_time(cls, value):
        if value.utcoffset() is None:
            raise ValueError("Order time needs timezone")
        return value


class MerchantMarketingSnapshot(EvidenceModel):
    tenant_id: str = Field(pattern=r"^[a-zA-Z0-9_-]{1,80}$")
    collected_at: datetime
    products: tuple[ProductCatalogRecord, ...]
    keywords: tuple[KeywordTrendEvidence, ...] = ()
    performance: tuple[PinPerformanceEvidence, ...] = ()
    orders: tuple[AttributedStoreOrderEvidence, ...] = ()
    orders_coverage_complete: bool = False
    setup_evidence: dict[str, str] = Field(default_factory=dict)

    @field_validator("collected_at")
    @classmethod
    def require_aware_time(cls, value):
        if value.utcoffset() is None:
            raise ValueError("Collection time needs timezone")
        return value.astimezone(UTC)

    @model_validator(mode="after")
    def reject_conflicting_product_ids(self):
        ids = [product.product_id for product in self.products]
        if len(ids) != len(set(ids)):
            raise ValueError("Duplicate product identity in merchant snapshot")
        return self
