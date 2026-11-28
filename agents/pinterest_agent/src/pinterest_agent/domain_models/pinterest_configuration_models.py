"""Configuration resolves local paths beside the configuration file, never the cwd."""

import json
from pathlib import Path
from typing import Literal

from pydantic import Field, model_validator

from pinterest_agent.domain_models.merchant_catalog_models import (
    MerchantProfile,
    StrictRecord,
    calculate_record_digest,
)


class PinterestLaunchConfiguration(StrictRecord):
    merchant: MerchantProfile
    catalog_path: Path
    catalog_reader: str = "canonical_json"
    source_options: dict = Field(default_factory=dict)
    research_path: Path
    output_directory: Path = Path("var/handoff")
    publishing_database_path: Path = Path("var/publication.sqlite3")
    intelligence_provider: str = "offline"
    openrouter_model: str | None = None
    openrouter_api_key_environment: str = "OPENROUTER_API_KEY"
    pinterest_token_environment: str = "PINTEREST_ACCESS_TOKEN"
    publication_mode: Literal["dry_run", "live"] = "dry_run"
    live_publication_enabled: bool = False
    # Per-run cap on total drafts (all creative variants included).
    max_pin_drafts: int = Field(default=10, ge=1, le=150)
    max_model_calls_per_run: int = Field(default=10, ge=1, le=50)
    # Wall-clock budget for model selection so prepare fits the plugins' 90s request timeout;
    # products beyond the budget use the deterministic offline selection.
    prepare_model_time_budget_seconds: int = Field(default=45, ge=5, le=80)
    # "source" keeps the merchant photo; "pillow" renders 1000x1500 (2:3) creatives.
    creative_renderer: Literal["source", "pillow"] = "source"
    creative_variants: list[Literal["pad", "pad_title", "crop"]] = Field(
        default_factory=lambda: ["pad_title"], min_length=1, max_length=3
    )
    copy_locale: str = Field(default="en", pattern=r"^[a-z]{2}(-[A-Z]{2})?$")
    # OAuth: refresh tokens are stored encrypted per tenant beside the publication database.
    pinterest_oauth_client_id_environment: str = "PINTEREST_APP_ID"
    pinterest_oauth_client_secret_environment: str = "PINTEREST_APP_SECRET"
    pinterest_token_encryption_key_environment: str = "PINTEREST_TOKEN_ENCRYPTION_KEY"
    # 429 handling for approved Pins: bounded exponential backoff honouring Retry-After.
    rate_limit_max_attempts: int = Field(default=6, ge=1, le=20)
    rate_limit_base_backoff_seconds: int = Field(default=60, ge=1, le=3600)
    rate_limit_max_backoff_seconds: int = Field(default=3600, ge=60, le=86400)
    # Server-owned policy: live Pins of products that became unavailable may be withdrawn
    # automatically by the scheduler. Otherwise they wait for an operator action.
    auto_withdraw_unavailable_live_pins: bool = False
    analytics_lookback_days: int = Field(default=30, ge=1, le=90)
    max_catalog_age_hours: int = Field(default=24, ge=1, le=168)
    max_research_age_days: int = Field(default=90, ge=1, le=366)
    extra_feature_names: list[str] = Field(default_factory=list)

    @model_validator(mode="after")
    def validate_model_and_live_configuration(self):
        if self.intelligence_provider == "openrouter" and not self.openrouter_model:
            raise ValueError("OpenRouter mode requires an explicit model ID")
        if self.publication_mode == "live":
            if not self.live_publication_enabled:
                raise ValueError("Live mode requires live_publication_enabled")
            if not self.merchant.pinterest_account_username:
                raise ValueError("Live mode requires pinterest_account_username")
        if len(set(self.creative_variants)) != len(self.creative_variants):
            raise ValueError("Creative variants must be unique")
        from pinterest_agent.feature_services.pin_copy_template_catalog import (
            PinCopyTemplateCatalog,
        )

        PinCopyTemplateCatalog.require_supported_locale(self.copy_locale)
        return self

    @property
    def pins_per_product(self) -> int:
        return len(self.creative_variants) if self.creative_renderer == "pillow" else 1

    def calculate_publication_policy_digest(self) -> str:
        return calculate_record_digest(
            {
                "merchant": self.merchant.model_dump(mode="json"),
                "publication_mode": self.publication_mode,
                "live_publication_enabled": self.live_publication_enabled,
                "pinterest_token_environment": self.pinterest_token_environment,
                "max_catalog_age_hours": self.max_catalog_age_hours,
            }
        )

    @classmethod
    def load_from_json_file(cls, path: Path):
        values = json.loads(path.read_text())
        base = path.resolve().parent
        for name in (
            "catalog_path",
            "research_path",
            "output_directory",
            "publishing_database_path",
        ):
            value = Path(values.get(name, cls.model_fields[name].default))
            values[name] = value if value.is_absolute() else (base / value).resolve()
        return cls.model_validate(values)
