"""Connection and health routes."""

from __future__ import annotations

import os

from fastapi import APIRouter, Depends


class ConnectionAndHealthApiRoutes:
    """Register only the connection and health endpoints."""

    def __init__(self, application_factory, require_viewer_access, require_operator_access):
        factory = application_factory
        viewer = require_viewer_access
        operator = require_operator_access
        router = APIRouter()

        @router.get("/health")
        def get_service_health():
            return {"status": "ok", "service": "whatsapp-premium"}

        @router.get("/tenants/{tenant_id}/connections", dependencies=[Depends(viewer)])
        def get_client_connection_metadata(tenant_id: str):
            tenant = factory.config.get_tenant_settings(tenant_id)
            return {
                "tenant_id": tenant.id,
                "execution_route": tenant.execution_route,
                "store_platform": tenant.store_platform,
                "provider": tenant.whatsapp.provider,
                "waba_id": tenant.whatsapp.waba_id,
                "phone_number_id": tenant.whatsapp.phone_number_id,
                "api_url": f"https://graph.facebook.com/{tenant.whatsapp.api_version}",
                "provider_credential_configured": bool(
                    os.environ.get(tenant.whatsapp.access_token_env)
                ),
                "openai_configured": bool(os.environ.get(tenant.openai_key_env)),
                "live_sending": tenant.policy.live_sending,
                "source_kinds": [s.kind for s in tenant.sources],
            }

        @router.post("/tenants/{tenant_id}/connections/verify", dependencies=[Depends(operator)])
        def verify_client_whatsapp_connection(tenant_id: str):
            provider = factory.build_client_automation_service(tenant_id).campaigns.provider
            if not hasattr(provider, "verify_phone_number_belongs_to_waba"):
                return {"status": "dry_run", "verified": False}
            return provider.verify_phone_number_belongs_to_waba()

        self.router = router
