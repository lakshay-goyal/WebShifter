"""Tenant authentication."""

from __future__ import annotations

import hmac
import os

from whatsapp_agent_premium.data_models.application_exceptions import (
    AuthenticationFailedError,
    ConfigurationError,
)


class TenantApiTokenAuthenticator:
    def __init__(self, factory):
        self.factory = factory

    def require_tenant_role_access(self, tenant_id: str, authorization: str, operator: bool):
        try:
            tenant = self.factory.config.get_tenant_settings(tenant_id)
        except ConfigurationError:
            raise AuthenticationFailedError("Invalid tenant credentials") from None
        if not authorization.startswith("Bearer "):
            raise AuthenticationFailedError("Bearer token required")
        supplied = authorization[7:]
        refs = [
            ref
            for t in self.factory.config.tenants
            for ref in (t.api_token_env, t.operator_token_env)
        ]
        values = [os.environ[ref] for ref in refs if os.environ.get(ref)]
        if len(set(values)) != len(values):
            raise ConfigurationError("API role credentials must have distinct values")
        allowed = (
            [tenant.operator_token_env]
            if operator
            else [tenant.api_token_env, tenant.operator_token_env]
        )
        if not any(
            len(os.environ.get(ref, "")) >= 32
            and hmac.compare_digest(supplied, os.environ.get(ref, ""))
            for ref in allowed
        ):
            raise AuthenticationFailedError("Invalid tenant or role credentials")
        return tenant_id
