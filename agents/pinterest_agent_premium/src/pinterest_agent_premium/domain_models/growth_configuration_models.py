"""Configuration names are explicit and secrets are environment references only."""

from hashlib import sha256
from pathlib import Path

from pydantic import Field, model_validator

from .marketing_evidence_models import EvidenceModel


class PinterestGrowthConfiguration(EvidenceModel):
    tenant_id: str = Field(pattern=r"^[a-zA-Z0-9_-]{1,80}$")
    brand_name: str = Field(min_length=1, max_length=80)
    snapshot_path: str
    database_path: str = "var/pinterest-premium.sqlite3"
    report_directory: str = "var/reports"
    catalog_validator_provider: str = "default"
    content_planner_provider: str = "default"
    metrics_calculator_provider: str = "default"
    source_provider: str = "json"
    extra_review_feature_names: tuple[str, ...] = ()
    landing_page_reviewer_provider: str = "default"
    source_options: dict = Field(default_factory=dict)
    reasoning_provider: str = "offline"
    publisher_provider: str = "dry_run"
    pinterest_account_id: str = "demo-account"
    board_ids_by_category: dict[str, str] = Field(default_factory=dict)
    default_board_id: str = Field(default="1001", pattern=r"^[0-9]{1,30}$")
    allowed_product_hosts: tuple[str, ...]
    allowed_image_hosts: tuple[str, ...]
    openrouter_model: str | None = None
    openrouter_api_key_environment: str = "OPENROUTER_API_KEY"
    pinterest_token_environment: str = "PINTEREST_ACCESS_TOKEN"
    monthly_ai_call_limit: int = Field(default=20, ge=0, le=10000)
    maximum_drafts_per_review: int = Field(default=4, ge=1, le=100)
    maximum_snapshot_age_hours: int = Field(default=48, ge=1, le=720)
    maximum_landing_page_evidence_age_hours: int = Field(default=168, ge=1, le=720)
    live_publication_enabled: bool = False
    pinterest_standard_access_confirmed: bool = False
    granted_pinterest_scopes: tuple[str, ...] = ()
    ads_enabled: bool = False
    approved_ad_budget: str | None = None
    ad_currency: str | None = None

    @model_validator(mode="after")
    def validate_live_activation(self):
        import re

        if any(
            not re.fullmatch(r"[0-9]{1,30}", value) for value in self.board_ids_by_category.values()
        ):
            raise ValueError("Board category mappings require numeric Pinterest IDs")
        if self.reasoning_provider == "openrouter" and not self.openrouter_model:
            raise ValueError("Configure an available OpenRouter model explicitly")
        if self.publisher_provider == "pinterest_v5" and not (
            self.live_publication_enabled
            and self.pinterest_standard_access_confirmed
            and {"pins:write", "user_accounts:read"}.issubset(self.granted_pinterest_scopes)
        ):
            raise ValueError(
                "Live publishing requires activation, Standard access, pins:write and user_accounts:read"
            )
        if self.publisher_provider == "dry_run" and self.live_publication_enabled:
            raise ValueError("Dry-run provider cannot enable live publication")
        return self

    def calculate_publication_configuration_fingerprint(self) -> str:
        return sha256(self.model_dump_json().encode()).hexdigest()

    @classmethod
    def load_from_json_file(cls, path: Path):
        config = cls.model_validate_json(path.read_text())
        updates = {}
        for name in ("snapshot_path", "database_path", "report_directory"):
            candidate = Path(getattr(config, name))
            updates[name] = (
                str((path.parent / candidate).resolve())
                if not candidate.is_absolute()
                else str(candidate)
            )
        return cls.model_validate({**config.model_dump(), **updates})
