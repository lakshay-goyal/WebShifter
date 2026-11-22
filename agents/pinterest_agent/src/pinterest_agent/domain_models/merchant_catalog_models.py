"""Canonical merchant facts. Missing information is preserved rather than inferred."""

from __future__ import annotations

import hashlib
import ipaddress
import json
from datetime import datetime
from decimal import Decimal
from typing import Literal
from urllib.parse import urlsplit

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class StrictRecord(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


def calculate_record_digest(record: BaseModel | dict) -> str:
    values = record.model_dump(mode="json") if isinstance(record, BaseModel) else record
    return hashlib.sha256(json.dumps(values, sort_keys=True).encode()).hexdigest()


def validate_public_https_url(value: str) -> str:
    parsed = urlsplit(value)
    host = parsed.hostname
    if parsed.scheme != "https" or not host or parsed.username or parsed.password:
        raise ValueError("A public HTTPS URL without embedded credentials is required")
    if parsed.port not in (None, 443) or host == "localhost" or "." not in host:
        raise ValueError("Only public HTTPS hosts on the standard port are allowed")
    if host.endswith((".local", ".localhost", ".internal", ".test")):
        raise ValueError("Private hosts are not allowed")
    try:
        address = ipaddress.ip_address(host)
    except ValueError:
        pass
    else:
        if not address.is_global:
            raise ValueError("Private IP addresses are not allowed")
    return value


class ProductRecord(StrictRecord):
    product_id: str = Field(pattern=r"^[A-Za-z0-9_-]{1,100}$")
    title: str = Field(min_length=1, max_length=90)
    category: str = Field(min_length=1, max_length=90)
    product_url: str = Field(min_length=1, max_length=2048)
    image_url: str | None = Field(default=None, min_length=1, max_length=2048)
    price: Decimal | None = Field(default=None, ge=0)
    currency: str | None = Field(default=None, pattern=r"^[A-Z]{3}$")
    in_stock: bool | None = None
    image_rights_confirmed: bool = False
    image_width: int | None = Field(default=None, ge=1)
    image_height: int | None = Field(default=None, ge=1)
    verified_facts: dict[str, str] = Field(default_factory=dict, max_length=20)

    @field_validator("product_url", "image_url")
    @classmethod
    def validate_destination_url(cls, value: str | None) -> str | None:
        return validate_public_https_url(value) if value is not None else None

    @field_validator("verified_facts")
    @classmethod
    def validate_fact_lengths(cls, value: dict[str, str]) -> dict[str, str]:
        if any(len(key) > 50 or len(fact) > 200 for key, fact in value.items()):
            raise ValueError("Verified fact keys/values must be bounded")
        return value


class SetupEvidence(StrictRecord):
    task_id: str
    status: Literal["verified", "pending", "unavailable"] = "pending"
    evidence_reference: str | None = Field(default=None, max_length=300)
    verified_at: datetime | None = None

    @model_validator(mode="after")
    def require_verification_evidence(self):
        if self.status == "verified":
            if not self.evidence_reference or not self.verified_at:
                raise ValueError("Verified setup tasks require a reference and verification time")
            if self.verified_at.tzinfo is None:
                raise ValueError("Verification time must include a timezone")
        return self


class MerchantProfile(StrictRecord):
    tenant_id: str = Field(pattern=r"^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$")
    brand_name: str = Field(min_length=1, max_length=80)
    storefront_url: str = Field(min_length=1, max_length=2048)
    store_platform: Literal["shopify", "woocommerce", "other"]
    market: str = Field(min_length=2, max_length=80)
    brand_color: str = Field(default="#183D32", pattern=r"^#[0-9A-Fa-f]{6}$")
    image_hosts: list[str] = Field(default_factory=list, max_length=20)
    board_ids_by_category: dict[str, str] = Field(default_factory=dict)
    pinterest_account_username: str | None = None
    setup_evidence: list[SetupEvidence] = Field(default_factory=list)

    @field_validator("storefront_url")
    @classmethod
    def validate_storefront_url(cls, value):
        return validate_public_https_url(value)

    @model_validator(mode="after")
    def require_unique_evidence(self):
        identifiers = [item.task_id for item in self.setup_evidence]
        if len(identifiers) != len(set(identifiers)):
            raise ValueError("Duplicate setup evidence task IDs")
        if any(not value.isdigit() for value in self.board_ids_by_category.values()):
            raise ValueError("Configured board IDs must be numeric Pinterest IDs")
        return self


class CatalogSnapshot(StrictRecord):
    tenant_id: str
    collected_at: datetime
    products: list[ProductRecord] = Field(max_length=5000)
    source: str = "merchant_export"

    @model_validator(mode="after")
    def require_unique_products_and_timezone(self):
        if self.collected_at.tzinfo is None:
            raise ValueError("Catalog collected_at must include a timezone")
        identities = [product.product_id for product in self.products]
        if len(identities) != len(set(identities)):
            raise ValueError("Duplicate product IDs")
        return self


class KeywordOpportunity(StrictRecord):
    keyword: str = Field(min_length=1, max_length=70)
    category: str = Field(min_length=1, max_length=90)
    source_reference: str = Field(min_length=1, max_length=300)
    observed_at: datetime
    relative_interest: float | None = Field(default=None, ge=0, le=100)
    season_label: str | None = Field(default=None, max_length=80)
    seasonal_start: datetime | None = None
    seasonal_end: datetime | None = None

    @model_validator(mode="after")
    def validate_evidence_times(self):
        for value in (self.observed_at, self.seasonal_start, self.seasonal_end):
            if value and value.tzinfo is None:
                raise ValueError("Research times require timezones")
        if (self.seasonal_start is None) != (self.seasonal_end is None):
            raise ValueError("Seasonal windows require both start and end")
        if self.seasonal_start and self.seasonal_end <= self.seasonal_start:
            raise ValueError("Seasonal window end must follow start")
        return self
