"""Server-owned tenant bindings never accept configuration or secrets from a browser."""

import os
import re
from pathlib import Path

from pydantic import BaseModel, ConfigDict, Field, model_validator


class PinterestServiceTenantBinding(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)
    tenant_id: str = Field(pattern=r"^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$")
    configuration_path: Path
    state_directory: Path
    viewer_token_environment: str
    operator_token_environment: str

    def read_role_token(self, role: str) -> str:
        name = getattr(self, f"{role}_token_environment")
        if not re.fullmatch(r"[A-Z][A-Z0-9_]{1,100}", name):
            raise ValueError("Invalid secret environment reference")
        token = os.environ.get(name, "")
        if len(token.encode()) < 32 or "\r" in token or "\n" in token:
            raise ValueError("Configure distinct role secrets of at least 32 bytes")
        return token


class PinterestServiceConfiguration(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)
    tenants: tuple[PinterestServiceTenantBinding, ...] = Field(min_length=1, max_length=100)

    @model_validator(mode="after")
    def validate_bindings(self):
        ids, secrets, directories = set(), set(), set()
        for binding in self.tenants:
            if binding.tenant_id in ids or binding.state_directory.resolve() in directories:
                raise ValueError("Tenant IDs and control state directories must be unique")
            ids.add(binding.tenant_id)
            directories.add(binding.state_directory.resolve())
            for role in ("viewer", "operator"):
                secret = binding.read_role_token(role)
                if secret in secrets:
                    raise ValueError("Tenant role tokens must be distinct")
                secrets.add(secret)
        return self

    @classmethod
    def load_from_json_file(cls, path: Path):
        import json

        values = json.loads(path.read_text())
        for binding in values["tenants"]:
            for field in ("configuration_path", "state_directory"):
                value = Path(binding[field])
                binding[field] = (
                    value if value.is_absolute() else (path.resolve().parent / value).resolve()
                )
        return cls.model_validate(values)
