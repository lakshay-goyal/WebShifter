"""Regression coverage for provider webhook verification and parsing."""

import base64
import hashlib
import hmac
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest

from whatsapp_agent_premium.application.settings_models import (
    ClientTenantSettings,
    DataSourceSettings,
)
from whatsapp_agent_premium.data_models.application_exceptions import (
    AuthenticationFailedError,
)
from whatsapp_agent_premium.data_models.collected_client_data import CollectedClientData
from whatsapp_agent_premium.data_models.commerce_records import CustomerContact
from whatsapp_agent_premium.data_models.marketing_campaign_records import (
    OutboundMarketingCampaign,
    WhatsAppMessageTemplate,
)
from whatsapp_agent_premium.messaging.meta_webhook_event_parsing import (
    MetaWhatsAppWebhookEventParser,
)
from whatsapp_agent_premium.messaging.webhook_signature_verification import (
    WebhookSignatureVerifier,
)

NOW = datetime(2026, 11, 22, 6, tzinfo=UTC)


@pytest.fixture
def eligible():
    tenant = ClientTenantSettings(id="demo", name="Demo", sources=[DataSourceSettings(kind="json")])
    tenant.whatsapp.waba_id = "123"
    tenant.policy.allowed_countries = ["IN"]
    tenant.policy.monthly_budget = Decimal(100)
    tenant.policy.approved_rate_ceiling = Decimal(1)
    contact = CustomerContact(
        id="c1",
        phone="919876543210",
        country="IN",
        marketing_consent="granted",
        consent_at=NOW - timedelta(days=1),
        consent_evidence="form:v1",
    )
    campaign = OutboundMarketingCampaign(
        id="launch",
        tenant_id="demo",
        objective="launch",
        template_name="launch_v1",
        language="en_US",
        contact_ids=["c1"],
        parameters={"c1": ["Verified item"]},
        scheduled_at=NOW - timedelta(hours=1),
        expires_at=NOW + timedelta(days=1),
        max_cost_per_message=Decimal(1),
        currency="INR",
    )
    template = WhatsAppMessageTemplate(
        name="launch_v1",
        language="en_US",
        category="MARKETING",
        status="APPROVED",
        body="Explore {{1}}",
        parameter_count=1,
        waba_id="123",
    )
    snapshot = CollectedClientData(tenant_id="demo", collected_at=NOW, contacts=[contact])
    return tenant, campaign, contact, template, snapshot


def test_webhook_signatures_use_exact_raw_bytes():
    body = b'{"entry":[]}'
    meta = "sha256=" + hmac.new(b"secret", body, hashlib.sha256).hexdigest()
    shopify = base64.b64encode(hmac.new(b"secret", body, hashlib.sha256).digest()).decode()
    WebhookSignatureVerifier.verify_meta_webhook_signature(body, meta, "secret")
    WebhookSignatureVerifier.verify_shopify_webhook_signature(body, shopify, "secret")
    with pytest.raises(AuthenticationFailedError):
        WebhookSignatureVerifier.verify_meta_webhook_signature(body + b" ", meta, "secret")
    with pytest.raises(AuthenticationFailedError):
        WebhookSignatureVerifier.verify_meta_webhook_signature(body, "", "secret")
    with pytest.raises(AuthenticationFailedError):
        WebhookSignatureVerifier.verify_meta_webhook_signature(body, "sha256=☃", "secret")


def test_parser_preserves_status_and_optout_without_identity_inference(eligible):
    tenant = eligible[0]
    tenant.whatsapp.phone_number_id = "456"
    payload = {
        "object": "whatsapp_business_account",
        "entry": [
            {
                "id": "123",
                "changes": [
                    {
                        "field": "messages",
                        "value": {
                            "metadata": {"phone_number_id": "456"},
                            "messages": [
                                {
                                    "id": "in1",
                                    "from": "919876543210",
                                    "timestamp": "1795327200",
                                    "type": "text",
                                    "text": {"body": " STOP "},
                                }
                            ],
                            "statuses": [
                                {
                                    "id": "out1",
                                    "status": "read",
                                    "timestamp": "1795327201",
                                    "recipient_id": "919876543210",
                                }
                            ],
                        },
                    }
                ],
            }
        ],
    }
    events = MetaWhatsAppWebhookEventParser().parse_meta_webhook_events(payload, tenant)
    assert {e.kind for e in events} == {"message.inbound", "contact.opted_out", "message.status"}
    assert all(e.customer_id is None for e in events)
    assert next(e for e in events if e.kind == "message.status").data["status"] == "read"
    assert [e.id for e in events] == [
        e.id for e in MetaWhatsAppWebhookEventParser().parse_meta_webhook_events(payload, tenant)
    ]
    payload["entry"][0]["id"] = "other-account"
    with pytest.raises(AuthenticationFailedError):
        MetaWhatsAppWebhookEventParser().parse_meta_webhook_events(payload, tenant)
