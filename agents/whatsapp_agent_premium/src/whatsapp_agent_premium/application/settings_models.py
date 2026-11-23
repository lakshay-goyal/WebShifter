"""Settings models."""

from __future__ import annotations

import json
from decimal import Decimal
from pathlib import Path
from zoneinfo import ZoneInfo

from pydantic import Field, model_validator

from whatsapp_agent_premium.data_models.application_exceptions import (
    ConfigurationError,
)
from whatsapp_agent_premium.data_models.integration_options import (
    CommercePlatform,
    WhatsAppDeliveryProvider,
    WorkflowExecutionRoute,
)
from whatsapp_agent_premium.data_models.validated_model_base import ValidatedDataModel


class DataSourceSettings(ValidatedDataModel):
    """Select a read-only source and the options required to construct it."""

    kind: str
    options: dict = Field(default_factory=dict)


class WhatsAppConnectionSettings(ValidatedDataModel):
    """Client WhatsApp account identifiers and server-side credential references."""

    provider: WhatsAppDeliveryProvider = WhatsAppDeliveryProvider.META_CLOUD_API
    waba_id: str = ""
    phone_number_id: str = ""
    access_token_env: str = "META_ACCESS_TOKEN"
    app_secret_env: str = "META_APP_SECRET"
    verify_token_env: str = "META_VERIFY_TOKEN"
    api_version: str = "v27.0"
    ownership_verified: bool = False
    conflicting_provider: bool = False


class MessageSendingPolicySettings(ValidatedDataModel):
    """Client-defined send limits, quiet hours, destinations, budget and pause state."""

    live_sending: bool = False
    paused: bool = False
    allowed_countries: list[str] = Field(default_factory=list)
    blocked_countries: list[str] = Field(default_factory=lambda: ["US"])
    max_messages_7_days: int = Field(default=2, ge=0)
    max_messages_daily: int = Field(default=100, ge=0)
    monthly_budget: Decimal = Field(default=Decimal(0), ge=0)
    currency: str = "INR"
    quiet_start_hour: int = Field(default=21, ge=0, le=23)
    quiet_end_hour: int = Field(default=9, ge=0, le=23)
    max_snapshot_age_minutes: int = Field(default=60, ge=1, le=1440)
    approved_rate_ceiling: Decimal | None = Field(default=None, gt=0)


class ClientTenantSettings(ValidatedDataModel):
    """All configured connections, permissions and reporting choices for one client."""

    id: str = Field(pattern=r"^[a-z0-9][a-z0-9_-]{0,63}$")
    name: str
    timezone: str = "Asia/Kolkata"
    execution_route: WorkflowExecutionRoute = WorkflowExecutionRoute.MANAGED_RUNTIME
    store_platform: CommercePlatform = CommercePlatform.SHOPIFY
    sources: list[DataSourceSettings] = Field(min_length=1)
    whatsapp: WhatsAppConnectionSettings = Field(default_factory=WhatsAppConnectionSettings)
    policy: MessageSendingPolicySettings = Field(default_factory=MessageSendingPolicySettings)
    reasoner: str = "offline"
    openai_model: str = "gpt-4.1-mini"
    openai_key_env: str = "OPENAI_API_KEY"
    monthly_ai_calls: int = Field(default=20, ge=0, le=10000)
    api_token_env: str = "PREMIUM_API_TOKEN"
    operator_token_env: str = "PREMIUM_OPERATOR_TOKEN"
    shopify_secret_env: str = "SHOPIFY_WEBHOOK_SECRET"
    shopify_domain: str | None = None
    report_webhook_url: str | None = None
    report_webhook_token_env: str = "REPORT_WEBHOOK_TOKEN"
    retention_days: int = Field(default=90, ge=1)

    @model_validator(mode="after")
    def validate_client_timezone(self):
        ZoneInfo(self.timezone)
        return self


class PremiumApplicationSettings(ValidatedDataModel):
    """Application storage settings and the isolated client configurations it serves."""

    tenants: list[ClientTenantSettings] = Field(min_length=1)
    database: str = "sqlite"
    database_path: str = "var/premium.sqlite3"
    database_url_env: str = "SUPABASE_DB_URL"
    output_dir: str = "var/reports"

    @model_validator(mode="after")
    def validate_unique_tenants_and_credentials(self):
        if len({t.id for t in self.tenants}) != len(self.tenants):
            raise ValueError("Tenant IDs must be unique")
        phones = [t.whatsapp.phone_number_id for t in self.tenants if t.whatsapp.phone_number_id]
        if len(set(phones)) != len(phones):
            raise ValueError("A WhatsApp phone connection cannot belong to multiple tenants")
        refs = [r for t in self.tenants for r in (t.api_token_env, t.operator_token_env)]
        if len(set(refs)) != len(refs):
            raise ValueError("Each tenant and role requires a distinct API token reference")
        return self

    def get_tenant_settings(self, tenant_id: str) -> ClientTenantSettings:
        """Return the configured client settings or reject an unknown client identifier."""
        for tenant in self.tenants:
            if tenant.id == tenant_id:
                return tenant
        raise ConfigurationError("Unknown tenant")

    @classmethod
    def load_from_json_file(cls, path: str):
        """Load validated application settings and resolve export paths relative to the configuration file."""
        base = Path(path).resolve().parent
        config = cls.model_validate(json.loads(Path(path).read_text()))
        for tenant in config.tenants:
            for source in tenant.sources:
                if source.kind == "json" and "path" in source.options:
                    source.options["path"] = str((base / source.options["path"]).resolve())
                if source.kind == "plugin_export" and "paths" in source.options:
                    source.options["paths"] = [
                        str((base / path).resolve()) for path in source.options["paths"]
                    ]
        return config
