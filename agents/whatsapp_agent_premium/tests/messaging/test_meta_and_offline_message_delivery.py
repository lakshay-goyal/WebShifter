"""Regression coverage for meta and offline message delivery."""

import json
from datetime import UTC, datetime

import httpx
import pytest

from whatsapp_agent_premium.application.environment_credentials import EnvironmentCredentialReader
from whatsapp_agent_premium.application.settings_models import (
    WhatsAppConnectionSettings,
)
from whatsapp_agent_premium.data_models.application_exceptions import (
    MessagePolicyViolationError,
)
from whatsapp_agent_premium.data_models.marketing_campaign_records import (
    WhatsAppMessageSubmission,
)
from whatsapp_agent_premium.messaging.marketing_template_drafting import (
    VerifiedProductTemplateDraftService,
)
from whatsapp_agent_premium.messaging.meta_cloud_message_delivery import (
    MetaCloudWhatsAppDeliveryClient,
)
from whatsapp_agent_premium.messaging.offline_message_delivery import (
    OfflineWhatsAppDeliveryClient,
)

NOW = datetime(2026, 11, 22, 6, tzinfo=UTC)


def meta_config():
    return WhatsAppConnectionSettings(waba_id="123", phone_number_id="456", ownership_verified=True)


def provider_for(handler, monkeypatch):
    monkeypatch.setenv("META_ACCESS_TOKEN", "test-secret")
    return MetaCloudWhatsAppDeliveryClient(
        meta_config(),
        EnvironmentCredentialReader(),
        httpx.Client(transport=httpx.MockTransport(handler)),
    )


def test_provider_fetches_template_without_token_in_url(monkeypatch):
    def handler(request):
        assert request.headers["authorization"] == "Bearer test-secret"
        assert "test-secret" not in str(request.url)
        return httpx.Response(
            200,
            json={
                "data": [
                    {
                        "name": "launch_v1",
                        "language": "en_US",
                        "category": "MARKETING",
                        "status": "APPROVED",
                        "components": [{"type": "BODY", "text": "Explore {{1}}"}],
                    }
                ]
            },
        )

    template = provider_for(handler, monkeypatch).get_current_template_approval(
        "launch_v1", "en_US"
    )
    assert template.parameter_count == 1
    assert template.waba_id == "123"


def test_provider_rejects_unsupported_template_components(monkeypatch):
    provider = provider_for(
        lambda r: httpx.Response(
            200,
            json={
                "data": [
                    {
                        "name": "launch_v1",
                        "language": "en_US",
                        "category": "MARKETING",
                        "status": "APPROVED",
                        "components": [
                            {"type": "BODY", "text": "Hi"},
                            {"type": "HEADER", "format": "IMAGE"},
                        ],
                    }
                ]
            },
        ),
        monkeypatch,
    )
    with pytest.raises(MessagePolicyViolationError):
        provider.get_current_template_approval("launch_v1", "en_US")


def test_provider_timeout_is_uncertain_and_never_retried(monkeypatch):
    calls = []

    def handler(request):
        calls.append(request.method)
        raise httpx.ReadTimeout("ambiguous submission")

    provider = provider_for(handler, monkeypatch)
    result = provider.submit_whatsapp_message(
        WhatsAppMessageSubmission(
            id="m",
            tenant_id="demo",
            contact_id="c",
            phone="919876543210",
            kind="text",
            text="Requested response",
        )
    )
    assert result.status == "uncertain"
    assert calls == ["POST"]


def test_provider_5xx_is_uncertain_and_4xx_rejected(monkeypatch):
    request = WhatsAppMessageSubmission(
        id="m", tenant_id="demo", contact_id="c", phone="919876543210", kind="text", text="Hello"
    )
    assert (
        provider_for(lambda r: httpx.Response(503), monkeypatch)
        .submit_whatsapp_message(request)
        .status
        == "uncertain"
    )
    assert (
        provider_for(lambda r: httpx.Response(400, json={"error": {"code": 131026}}), monkeypatch)
        .submit_whatsapp_message(request)
        .status
        == "rejected"
    )


def test_provider_maps_submission_not_delivery(monkeypatch):
    seen = []

    def handler(request):
        seen.append(json.loads(request.content))
        return httpx.Response(200, json={"messages": [{"id": "wamid.test"}]})

    result = provider_for(handler, monkeypatch).submit_whatsapp_message(
        WhatsAppMessageSubmission(
            id="m",
            tenant_id="demo",
            contact_id="c",
            phone="919876543210",
            template_name="launch_v1",
            language="en_US",
            parameters=["Product"],
        )
    )
    assert result.status == "submitted"
    assert result.provider_id == "wamid.test"
    assert seen[0]["template"]["components"][0]["parameters"][0]["text"] == "Product"


def test_dryrun_cannot_claim_real_submission():
    provider = OfflineWhatsAppDeliveryClient()
    result = provider.submit_whatsapp_message(
        WhatsAppMessageSubmission(
            id="m",
            tenant_id="demo",
            contact_id="c",
            phone="919876543210",
            template_name="premium_update",
            language="en_US",
            parameters=["Product"],
        )
    )
    assert result.status == "dry_run"
    assert result.provider_id is None
    assert provider.get_current_template_approval("premium_update", "en_US").status == "APPROVED"


def test_template_draft_never_claims_provider_approval():
    draft = VerifiedProductTemplateDraftService().draft_template_from_verified_product_facts(
        "update_v1", "en_US", "123", {"product": "Verified item"}
    )
    assert draft.status == "DRAFT"
    assert "Verified item" in draft.body
    assert "discount" not in draft.body.lower()
