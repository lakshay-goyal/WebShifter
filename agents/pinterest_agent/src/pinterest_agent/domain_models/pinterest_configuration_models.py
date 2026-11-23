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
    max_pin_drafts: int = Field(default=10, ge=1, le=50)
    max_model_calls_per_run: int = Field(default=10, ge=1, le=50)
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
        return self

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
