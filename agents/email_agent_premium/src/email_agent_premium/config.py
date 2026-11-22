"""Strict tenant configuration without storing credentials in JSON."""

from __future__ import annotations

import os
from pathlib import Path

from pydantic import Field, model_validator

from .domain import Record, TenantConfig


class ServiceConfig(Record):
    data_dir: Path = Path("var")
    tenants: list[TenantConfig] = Field(min_length=1)

    @model_validator(mode="after")
    def unique_tenants(self) -> ServiceConfig:
        identifiers = [tenant.id for tenant in self.tenants]
        if len(identifiers) != len(set(identifiers)):
            raise ValueError("tenant IDs must be unique")
        for attribute in (
            "api_token_env",
            "read_token_env",
            "webhook_secret_env",
            "link_secret_env",
        ):
            names = [getattr(tenant, attribute) for tenant in self.tenants]
            if len(names) != len(set(names)):
                raise ValueError(f"each tenant must use a distinct {attribute}")
        return self

    def tenant(self, tenant_id: str) -> TenantConfig:
        for tenant in self.tenants:
            if tenant.id == tenant_id:
                return tenant
        raise ValueError(f"unknown tenant: {tenant_id}")


class ConfigLoader:
    def load(self, path: str | Path) -> ServiceConfig:
        config_path = Path(path).resolve()
        config = ServiceConfig.model_validate_json(config_path.read_text())
        # All paths have one stable base, including when invoked by cron from /.
        if not config.data_dir.is_absolute():
            config.data_dir = (config_path.parent / config.data_dir).resolve()
        for tenant in config.tenants:
            for source in tenant.sources:
                if source.kind in {"fixture", "export"} and "path" in source.options:
                    source_path = Path(source.options["path"])
                    if not source_path.is_absolute():
                        source.options["path"] = str(config_path.parent / source_path)
        return config


class EnvironmentSecrets:
    def require(self, name: str) -> str:
        value = os.environ.get(name, "")
        if not value:
            raise ValueError(f"missing environment variable: {name}")
        return value

    def optional(self, name: str) -> str | None:
        return os.environ.get(name) or None
