"""Webhook signature verification."""

from __future__ import annotations

import base64
import hashlib
import hmac
import re

from whatsapp_agent_premium.data_models.application_exceptions import (
    AuthenticationFailedError,
)


class WebhookSignatureVerifier:
    @staticmethod
    def verify_meta_webhook_signature(raw_body: bytes, signature: str, secret: str) -> None:
        expected = "sha256=" + hmac.new(secret.encode(), raw_body, hashlib.sha256).hexdigest()
        if (
            not secret
            or not re.fullmatch(r"sha256=[0-9a-f]{64}", signature)
            or not hmac.compare_digest(expected, signature)
        ):
            raise AuthenticationFailedError("Invalid Meta webhook signature")

    @staticmethod
    def verify_shopify_webhook_signature(raw_body: bytes, signature: str, secret: str) -> None:
        expected = base64.b64encode(hmac.new(secret.encode(), raw_body, hashlib.sha256).digest())
        if not secret or not signature or not hmac.compare_digest(expected, signature.encode()):
            raise AuthenticationFailedError("Invalid Shopify webhook signature")

    @staticmethod
    def verify_meta_subscription_challenge(
        mode: str, token: str, challenge: str, expected_token: str
    ) -> str:
        if (
            mode != "subscribe"
            or not expected_token
            or not hmac.compare_digest(token.encode(), expected_token.encode())
        ):
            raise AuthenticationFailedError("Invalid webhook verification token")
        if not challenge or len(challenge) > 512:
            raise AuthenticationFailedError("Invalid webhook challenge")
        return challenge
