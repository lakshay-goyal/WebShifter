from fastapi.testclient import TestClient

from whatsapp_agent_premium.api.api_application import create_whatsapp_premium_api
from whatsapp_agent_premium.application.application_factory import (
    ClientAutomationApplicationFactory,
)
from whatsapp_agent_premium.application.settings_models import PremiumApplicationSettings


def test_authentication_and_cross_tenant_access(tmp_path, monkeypatch):
    monkeypatch.setenv("A_VIEW", "a" * 40)
    monkeypatch.setenv("A_OP", "b" * 40)
    monkeypatch.setenv("B_VIEW", "c" * 40)
    monkeypatch.setenv("B_OP", "d" * 40)
    config = PremiumApplicationSettings(
        database_path=str(tmp_path / "db.sqlite"),
        tenants=[
            {
                "id": "a",
                "name": "A",
                "sources": [{"kind": "json", "options": {"path": "not-used"}}],
                "api_token_env": "A_VIEW",
                "operator_token_env": "A_OP",
            },
            {
                "id": "b",
                "name": "B",
                "sources": [{"kind": "json", "options": {"path": "not-used"}}],
                "api_token_env": "B_VIEW",
                "operator_token_env": "B_OP",
            },
        ],
    )
    client = TestClient(create_whatsapp_premium_api(ClientAutomationApplicationFactory(config)))
    assert client.get("/health").status_code == 200
    assert client.get("/tenants/a/connections").status_code == 401
    headers = {"Authorization": "Bearer " + "a" * 40}
    assert client.get("/tenants/a/connections", headers=headers).status_code == 200
    assert client.get("/tenants/b/connections", headers=headers).status_code == 401
    assert (
        client.post("/tenants/a/pause", json={"paused": True}, headers=headers).status_code == 401
    )
    assert "access_token" not in client.get("/tenants/a/connections", headers=headers).text


def test_invalid_webhook_signature_is_rejected_before_parse(tmp_path, monkeypatch):
    monkeypatch.setenv("META_APP_SECRET", "test-secret")
    config = PremiumApplicationSettings(
        database_path=str(tmp_path / "db.sqlite"),
        tenants=[
            {
                "id": "demo",
                "name": "Demo",
                "sources": [{"kind": "json", "options": {"path": "not-used"}}],
            }
        ],
    )
    client = TestClient(create_whatsapp_premium_api(ClientAutomationApplicationFactory(config)))
    assert client.post("/webhooks/demo/meta", json={"object": "fake"}).status_code == 401
    assert client.post("/webhooks/demo/meta", content=b"not-json").status_code == 401
