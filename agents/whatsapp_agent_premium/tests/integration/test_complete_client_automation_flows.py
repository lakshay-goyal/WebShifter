import hashlib
import hmac
import json
from datetime import timedelta
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient

from whatsapp_agent_premium.api.api_application import create_whatsapp_premium_api
from whatsapp_agent_premium.application.application_factory import (
    ClientAutomationApplicationFactory,
)
from whatsapp_agent_premium.application.settings_models import PremiumApplicationSettings
from whatsapp_agent_premium.data_models.application_exceptions import MessagePolicyViolationError
from whatsapp_agent_premium.data_models.marketing_campaign_records import (
    OutboundMarketingCampaign,
)
from whatsapp_agent_premium.data_models.time_windows import TimeWindow, get_current_utc_time
from whatsapp_agent_premium.demo.synthetic_client_data import SyntheticClientDataFactory


def fixture_app(tmp_path, monkeypatch):
    monkeypatch.setenv("DEMO_VIEW", "view-" + "a" * 40)
    monkeypatch.setenv("DEMO_OP", "op-" + "b" * 40)
    monkeypatch.setenv("META_APP_SECRET", "webhook-test-secret")
    now = get_current_utc_time()
    path = tmp_path / "snapshot.json"
    path.write_text(json.dumps(SyntheticClientDataFactory().create_synthetic_client_snapshot(now)))
    config = PremiumApplicationSettings(
        database_path=str(tmp_path / "db.sqlite"),
        output_dir=str(tmp_path / "reports"),
        tenants=[
            {
                "id": "demo",
                "name": "Demo",
                "sources": [{"kind": "json", "options": {"path": str(path)}}],
                "api_token_env": "DEMO_VIEW",
                "operator_token_env": "DEMO_OP",
                "whatsapp": {"waba_id": "demo-waba", "phone_number_id": "123"},
                "policy": {
                    "allowed_countries": ["IN"],
                    "monthly_budget": "100",
                    "approved_rate_ceiling": "1",
                    "quiet_start_hour": 0,
                    "quiet_end_hour": 0,
                },
            }
        ],
    )
    factory = ClientAutomationApplicationFactory(config)
    return (
        factory,
        TestClient(create_whatsapp_premium_api(factory)),
        {"Authorization": "Bearer op-" + "b" * 40},
        now,
    )


def test_api_complete_report_campaign_and_signed_stop(tmp_path, monkeypatch):
    factory, client, headers, now = fixture_app(tmp_path, monkeypatch)
    response = client.post(
        "/tenants/demo/reviews",
        headers=headers,
        json={
            "cadence": "weekly",
            "window": {"start": (now - timedelta(days=7)).isoformat(), "end": now.isoformat()},
        },
    )
    assert response.status_code == 200, response.text
    report_id = response.json()["id"]
    assert (
        client.get(f"/tenants/demo/reports/{report_id}?format=html", headers=headers).status_code
        == 200
    )
    campaign = {
        "id": "api-campaign",
        "tenant_id": "demo",
        "objective": "Synthetic survey",
        "template_name": "premium_update",
        "language": "en_US",
        "contact_ids": ["demo-c2"],
        "parameters": {"demo-c2": ["Demo update"]},
        "scheduled_at": now.isoformat(),
        "expires_at": (now + timedelta(hours=1)).isoformat(),
        "max_cost_per_message": "1",
        "currency": "INR",
    }
    drafted = client.post("/tenants/demo/campaigns", headers=headers, json=campaign)
    assert drafted.status_code == 200, drafted.text
    approved = client.post(
        "/tenants/demo/campaigns/api-campaign/approve",
        headers=headers,
        json={"digest": drafted.json()["digest"], "reviewer": "Synthetic test operator"},
    )
    assert approved.status_code == 200, approved.text
    payload = {
        "object": "whatsapp_business_account",
        "entry": [
            {
                "id": "demo-waba",
                "changes": [
                    {
                        "field": "messages",
                        "value": {
                            "metadata": {"phone_number_id": "123"},
                            "messages": [
                                {
                                    "from": "919999999992",
                                    "id": "wamid.stop",
                                    "timestamp": str(int(now.timestamp())),
                                    "type": "text",
                                    "text": {"body": "STOP"},
                                }
                            ],
                        },
                    }
                ],
            }
        ],
    }
    raw = json.dumps(payload).encode()
    signature = "sha256=" + hmac.new(b"webhook-test-secret", raw, hashlib.sha256).hexdigest()
    receipt = client.post(
        "/webhooks/demo/meta",
        content=raw,
        headers={"X-Hub-Signature-256": signature, "Content-Type": "application/json"},
    )
    assert receipt.status_code == 200, receipt.text
    assert receipt.json()["accepted"] == 2
    duplicate = client.post(
        "/webhooks/demo/meta",
        content=raw,
        headers={"X-Hub-Signature-256": signature, "Content-Type": "application/json"},
    )
    assert duplicate.json()["duplicates"] == 2
    dispatched = client.post("/tenants/demo/dispatch", headers=headers)
    assert dispatched.status_code == 200, dispatched.text
    assert dispatched.json()[0]["status"] == "blocked"
    assert (
        factory.repository.list_tenant_records("demo", "managed_message")[0]["direction"]
        == "inbound"
    )


def test_experiment_holdout_cannot_be_queued(tmp_path, monkeypatch):
    factory, _client, _headers, now = fixture_app(tmp_path, monkeypatch)
    runtime = factory.build_client_automation_service("demo")
    plan = runtime.campaigns.experiments.create_experiment_plan(
        "test",
        runtime.collect_latest_protected_client_data(now),
        ["demo-c1", "demo-c2"],
        TimeWindow(start=now, end=now + timedelta(days=1)),
        30,
    )
    runtime.campaigns.experiments.approve_experiment_plan("test", "operator")
    contact = "demo-c1"
    assigned = plan["assignments"][contact]
    opposite = "variant" if assigned != "variant" else "control"
    campaign = OutboundMarketingCampaign(
        id="invalid-group",
        tenant_id="demo",
        objective="Test",
        template_name="premium_update",
        language="en_US",
        contact_ids=[contact],
        parameters={contact: ["Demo"]},
        scheduled_at=now,
        expires_at=now + timedelta(hours=1),
        max_cost_per_message=1,
        currency="INR",
        experiment_id="test",
        experiment_group=opposite,
    )
    with pytest.raises(MessagePolicyViolationError):
        runtime.campaigns.create_campaign_draft(campaign, now)
    assert factory.repository.list_tenant_records("demo", "outbox") == []


def test_erasure_removes_reports_segments_and_blocks_future_source_orders(tmp_path, monkeypatch):
    factory, client, headers, now = fixture_app(tmp_path, monkeypatch)
    runtime = factory.build_client_automation_service("demo")
    assert runtime.collect_latest_protected_client_data(now).orders
    response = client.delete("/tenants/demo/contacts/demo-c1", headers=headers)
    assert response.status_code == 200
    snapshot = runtime.collect_latest_protected_client_data(now)
    assert not snapshot.orders
    assert all(c.id != "demo-c1" for c in snapshot.contacts)


def test_quiet_hours_are_deferred_without_losing_outbox(tmp_path, monkeypatch):
    factory, client, headers, now = fixture_app(tmp_path, monkeypatch)
    runtime = factory.build_client_automation_service("demo")
    hour = now.astimezone(ZoneInfo("Asia/Kolkata")).hour
    runtime.tenant.policy.quiet_start_hour = hour
    runtime.tenant.policy.quiet_end_hour = (hour + 1) % 24
    campaign = {
        "id": "quiet",
        "tenant_id": "demo",
        "objective": "Test",
        "template_name": "premium_update",
        "language": "en_US",
        "contact_ids": ["demo-c2"],
        "parameters": {"demo-c2": ["Demo"]},
        "scheduled_at": now.isoformat(),
        "expires_at": (now + timedelta(days=1)).isoformat(),
        "max_cost_per_message": "1",
        "currency": "INR",
    }
    draft = client.post("/tenants/demo/campaigns", headers=headers, json=campaign).json()
    assert (
        client.post(
            "/tenants/demo/campaigns/quiet/approve",
            headers=headers,
            json={"digest": draft["digest"], "reviewer": "test"},
        ).status_code
        == 200
    )
    result = client.post("/tenants/demo/dispatch", headers=headers).json()
    assert result[0]["status"] == "queued"
    assert "quiet_hours" in result[0]["reason"]


def test_service_reply_idempotency_survives_payload_cleanup(tmp_path, monkeypatch):
    from whatsapp_agent_premium.data_models.application_exceptions import OperationConflictError
    from whatsapp_agent_premium.data_models.marketing_campaign_records import (
        WhatsAppSubmissionResult,
    )

    factory, _client, _headers, now = fixture_app(tmp_path, monkeypatch)
    path = tmp_path / "snapshot.json"
    data = json.loads(path.read_text())
    data["contacts"][1]["last_inbound_at"] = now.isoformat()
    path.write_text(json.dumps(data))
    runtime = factory.build_client_automation_service("demo")
    runtime.tenant.policy.live_sending = True
    runtime.tenant.whatsapp.ownership_verified = True
    runtime.clock = lambda: now

    class Provider:
        calls = 0

        def submit_whatsapp_message(self, request):
            self.calls += 1
            return WhatsAppSubmissionResult(status="submitted", provider_id="wamid.service-test")

    provider = Provider()
    runtime.campaigns.provider = provider
    result = runtime.send_requested_service_reply(
        "demo-c2", "Requested product answer", "stable-key", now, 1
    )
    assert result["status"] == "submitted"
    assert (
        runtime.send_requested_service_reply(
            "demo-c2", "Requested product answer", "stable-key", now, 1
        )
        == result
    )
    with pytest.raises(OperationConflictError):
        runtime.send_requested_service_reply("demo-c2", "Changed answer", "stable-key", now, 1)
    factory.repository.delete_tenant_record("demo", "service_reply", "service-stable-key")
    with pytest.raises(OperationConflictError):
        runtime.send_requested_service_reply(
            "demo-c2", "Requested product answer", "stable-key", now, 1
        )
    assert provider.calls == 1


def test_product_price_change_invalidates_reviewed_campaign(tmp_path, monkeypatch):
    factory, _client, _headers, now = fixture_app(tmp_path, monkeypatch)
    runtime = factory.build_client_automation_service("demo")
    campaign = OutboundMarketingCampaign(
        id="catalog-change",
        tenant_id="demo",
        objective="Product update",
        template_name="premium_update",
        language="en_US",
        contact_ids=["demo-c2"],
        parameters={"demo-c2": ["Demo shoe costs INR 2400"]},
        product_ids=["demo-shoe"],
        scheduled_at=now,
        expires_at=now + timedelta(hours=1),
        max_cost_per_message=1,
        currency="INR",
    )
    draft = runtime.campaigns.create_campaign_draft(campaign, now)
    runtime.campaigns.approve_reviewed_campaign(campaign.id, draft["digest"], "test", now)
    path = tmp_path / "snapshot.json"
    data = json.loads(path.read_text())
    data["products"][0]["price"] = "2500"
    path.write_text(json.dumps(data))
    results = runtime.campaigns.dispatch_due_approved_campaign_messages(now)
    assert results[0]["status"] == "blocked"
    assert results[0]["reason"] == "Catalog facts changed since review"
