"""Meta cloud message delivery."""

from __future__ import annotations

import re
from typing import Any

import httpx

from whatsapp_agent_premium.application.environment_credentials import EnvironmentCredentialReader
from whatsapp_agent_premium.application.settings_models import WhatsAppConnectionSettings
from whatsapp_agent_premium.data_models.application_exceptions import (
    ConfigurationError,
    DataCollectionError,
    MessagePolicyViolationError,
    TenantRecordNotFoundError,
)
from whatsapp_agent_premium.data_models.marketing_campaign_records import (
    WhatsAppMessageSubmission,
    WhatsAppMessageTemplate,
    WhatsAppSubmissionResult,
)


class MetaCloudWhatsAppDeliveryClient:
    """Transport only: callers must use the policy gateway and durable outbox.

    The adapter uses header authentication, bounded reads and no redirects. It
    never resends an uncertain request. Client injection enables offline tests.
    """

    def __init__(
        self,
        config: WhatsAppConnectionSettings,
        credentials: EnvironmentCredentialReader,
        client: httpx.Client | None = None,
    ):
        if not re.fullmatch(r"v\d+\.\d+", config.api_version):
            raise ConfigurationError("Invalid Meta API version")
        if not config.waba_id.isdigit() or not config.phone_number_id.isdigit():
            raise ConfigurationError("Meta WABA and phone-number IDs must be numeric")
        self.config, self.credentials = config, credentials
        self.client = client or httpx.Client(timeout=20, follow_redirects=False)
        self.base = f"https://graph.facebook.com/{config.api_version}"

    def _build_authorization_headers(self) -> dict[str, str]:
        return {
            "Authorization": f"Bearer {self.credentials.get_environment_secret(self.config.access_token_env)}"
        }

    def _fetch_meta_api_json(self, path: str, params: dict[str, Any]) -> dict:
        try:
            response = self.client.get(
                f"{self.base}/{path}", params=params, headers=self._build_authorization_headers()
            )
            response.raise_for_status()
            if len(response.content) > 2_000_000:
                raise DataCollectionError("Meta response exceeds read limit")
            data = response.json()
            if not isinstance(data, dict) or "error" in data:
                raise DataCollectionError("Meta returned an invalid response")
            return data
        except (httpx.HTTPError, ValueError) as exc:
            raise DataCollectionError(
                "Meta read failed; check account credentials and permissions"
            ) from exc

    def get_current_template_approval(self, name: str, language: str) -> WhatsAppMessageTemplate:
        """Read the current WABA template; unsupported component payloads fail explicitly."""
        if not re.fullmatch(r"[a-z0-9_]{1,512}", name):
            raise MessagePolicyViolationError("Invalid template name")
        after = None
        seen = set()
        for _ in range(100):
            params = {
                "name": name,
                "fields": "name,language,status,category,components,quality_score",
                "limit": 100,
            }
            if after:
                params["after"] = after
            payload = self._fetch_meta_api_json(f"{self.config.waba_id}/message_templates", params)
            for item in payload.get("data", []):
                if item.get("name") == name and item.get("language") == language:
                    return self._normalize_meta_template_response(item)
            paging = payload.get("paging", {})
            if not paging.get("next"):
                raise TenantRecordNotFoundError(
                    "Template locale was not found in the configured account"
                )
            after = paging.get("cursors", {}).get("after")
            if not after or after in seen:
                raise DataCollectionError("Meta returned an invalid pagination cursor")
            seen.add(after)
        raise DataCollectionError("Meta template pagination exceeds read limit")

    def _normalize_meta_template_response(self, item: dict) -> WhatsAppMessageTemplate:
        body = None
        for component in item.get("components", []):
            kind = component.get("type")
            if kind == "BODY":
                if body is not None:
                    raise MessagePolicyViolationError(
                        "Multiple template body components are unsupported"
                    )
                body = component.get("text", "")
            elif kind == "FOOTER" and "{{" not in component.get("text", ""):
                continue
            else:
                raise MessagePolicyViolationError(
                    "This sender supports body text templates and static footers only"
                )
        if not body or len(body) > 4096:
            raise MessagePolicyViolationError("Template body is unavailable or too large")
        placeholders = re.findall(r"\{\{([^{}]+)\}\}", body)
        numeric = {int(value) for value in placeholders if value.isdigit()}
        if any(not value.isdigit() for value in placeholders) or numeric != set(
            range(1, len(numeric) + 1)
        ):
            raise MessagePolicyViolationError(
                "Only contiguous positional body parameters are supported"
            )
        quality = item.get("quality_score")
        if isinstance(quality, dict):
            quality = quality.get("score")
        return WhatsAppMessageTemplate(
            name=item["name"],
            language=item["language"],
            status=item["status"],
            category=item["category"],
            body=body,
            parameter_count=len(numeric),
            waba_id=self.config.waba_id,
            quality=quality,
        )

    def verify_phone_number_belongs_to_waba(self) -> dict:
        """Verify this token can see the configured phone in the configured WABA.

        This confirms API association, not a legal ownership claim or the absence
        of another provider contract; those remain explicit onboarding checks.
        """
        after = None
        seen = set()
        for _ in range(100):
            params = {
                "fields": "id,display_phone_number,verified_name,quality_rating",
                "limit": 100,
            }
            if after:
                params["after"] = after
            payload = self._fetch_meta_api_json(f"{self.config.waba_id}/phone_numbers", params)
            for phone in payload.get("data", []):
                if phone.get("id") == self.config.phone_number_id:
                    return {
                        "connected": True,
                        "phone_number_id": phone["id"],
                        "waba_id": self.config.waba_id,
                        "quality_rating": phone.get("quality_rating"),
                    }
            paging = payload.get("paging", {})
            if not paging.get("next"):
                raise ConfigurationError("Configured phone is not associated with this WABA")
            after = paging.get("cursors", {}).get("after")
            if not after or after in seen:
                raise DataCollectionError("Meta returned an invalid pagination cursor")
            seen.add(after)
        raise DataCollectionError("Meta phone pagination exceeds read limit")

    def submit_whatsapp_message(
        self, request: WhatsAppMessageSubmission
    ) -> WhatsAppSubmissionResult:
        """Submit one provider request and classify its outcome; the caller must authorize the message first."""
        if not self.config.ownership_verified or self.config.conflicting_provider:
            raise ConfigurationError(
                "WhatsApp account ownership and provider checks are incomplete"
            )
        payload = self._build_whatsapp_submission_payload(request)
        try:
            response = self.client.post(
                f"{self.base}/{self.config.phone_number_id}/messages",
                headers=self._build_authorization_headers(),
                json=payload,
            )
        except httpx.TransportError:
            return WhatsAppSubmissionResult(status="uncertain", reason="transport_outcome_unknown")
        if response.status_code >= 500 or response.status_code in {408, 307, 308}:
            return WhatsAppSubmissionResult(
                status="uncertain", reason=f"http_outcome_unknown:{response.status_code}"
            )
        if not response.is_success:
            return WhatsAppSubmissionResult(
                status="rejected", reason=f"meta_rejected:{response.status_code}"
            )
        try:
            body = response.json()
            provider_id = body["messages"][0]["id"]
            if not isinstance(provider_id, str) or not provider_id:
                raise ValueError("No provider ID")
            return WhatsAppSubmissionResult(status="submitted", provider_id=provider_id)
        except (ValueError, KeyError, IndexError, TypeError):
            return WhatsAppSubmissionResult(
                status="uncertain", reason="accepted_response_without_message_id"
            )

    @staticmethod
    def _build_whatsapp_submission_payload(request: WhatsAppMessageSubmission) -> dict:
        if not re.fullmatch(r"\+?[1-9]\d{7,14}", request.phone):
            raise MessagePolicyViolationError("Invalid recipient phone")
        payload = {
            "messaging_product": "whatsapp",
            "recipient_type": "individual",
            "to": request.phone.lstrip("+"),
            "type": request.kind,
        }
        if request.kind == "text":
            if not request.text or not request.text.strip() or len(request.text) > 4096:
                raise MessagePolicyViolationError("Service text must contain 1–4096 characters")
            payload["text"] = {"body": request.text, "preview_url": False}
        else:
            if not request.template_name or not request.language:
                raise MessagePolicyViolationError("Template name and language are required")
            if any(not value.strip() or len(value) > 1024 for value in request.parameters):
                raise MessagePolicyViolationError("Invalid template body parameters")
            template = {"name": request.template_name, "language": {"code": request.language}}
            if request.parameters:
                template["components"] = [
                    {
                        "type": "body",
                        "parameters": [
                            {"type": "text", "text": value} for value in request.parameters
                        ],
                    }
                ]
            payload["template"] = template
        return payload
