"""Provider webhook routes."""

from __future__ import annotations

import hmac

from fastapi import APIRouter, Header, Query, Request
from fastapi.responses import PlainTextResponse

from whatsapp_agent_premium.api.verified_webhook_request_reader import (
    read_bounded_and_verified_json_request,
)
from whatsapp_agent_premium.data_models.application_exceptions import (
    AuthenticationFailedError,
    MessagePolicyViolationError,
)
from whatsapp_agent_premium.data_models.time_windows import get_current_utc_time
from whatsapp_agent_premium.messaging.webhook_signature_verification import (
    WebhookSignatureVerifier,
)


class ProviderWebhookApiRoutes:
    """Register only the provider webhook endpoints."""

    def __init__(self, application_factory, require_viewer_access, require_operator_access):
        factory = application_factory
        router = APIRouter()

        @router.get("/webhooks/{tenant_id}/meta")
        def verify_meta_webhook_subscription(
            tenant_id: str,
            mode: str = Query(alias="hub.mode"),
            token: str = Query(alias="hub.verify_token"),
            challenge: str = Query(alias="hub.challenge"),
        ):
            tenant = factory.config.get_tenant_settings(tenant_id)
            return PlainTextResponse(
                WebhookSignatureVerifier.verify_meta_subscription_challenge(
                    mode,
                    token,
                    challenge,
                    factory.credentials.get_environment_secret(tenant.whatsapp.verify_token_env),
                )
            )

        @router.post("/webhooks/{tenant_id}/meta")
        async def receive_signed_meta_webhook(
            tenant_id: str, request: Request, x_hub_signature_256: str = Header(default="")
        ):
            tenant = factory.config.get_tenant_settings(tenant_id)
            secret = factory.credentials.get_environment_secret(tenant.whatsapp.app_secret_env)
            _raw, payload = await read_bounded_and_verified_json_request(
                request,
                verify=lambda raw: WebhookSignatureVerifier.verify_meta_webhook_signature(
                    raw, x_hub_signature_256, secret
                ),
            )
            return factory.build_client_automation_service(
                tenant_id
            ).events.ingest_verified_meta_webhook(payload, get_current_utc_time())

        @router.post("/webhooks/{tenant_id}/shopify")
        async def receive_signed_shopify_webhook(
            tenant_id: str,
            request: Request,
            x_shopify_hmac_sha256: str = Header(default=""),
            x_shopify_shop_domain: str = Header(default=""),
            x_shopify_topic: str = Header(default=""),
            x_shopify_event_id: str = Header(default=""),
        ):
            tenant = factory.config.get_tenant_settings(tenant_id)
            secret = factory.credentials.get_environment_secret(tenant.shopify_secret_env)
            _raw, payload = await read_bounded_and_verified_json_request(
                request,
                verify=lambda raw: WebhookSignatureVerifier.verify_shopify_webhook_signature(
                    raw, x_shopify_hmac_sha256, secret
                ),
            )
            if not tenant.shopify_domain or not hmac.compare_digest(
                tenant.shopify_domain.lower(), x_shopify_shop_domain.lower()
            ):
                raise AuthenticationFailedError("Shopify shop does not belong to this tenant")
            if not x_shopify_event_id:
                raise MessagePolicyViolationError("Stable Shopify event ID required")
            return factory.build_client_automation_service(
                tenant_id
            ).events.ingest_verified_shopify_webhook(
                payload, x_shopify_topic, x_shopify_event_id, get_current_utc_time()
            )

        self.router = router
