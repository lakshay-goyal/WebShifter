import json

from fastapi.testclient import TestClient

from whatsapp_agent_premium.api.api_application import create_whatsapp_premium_api
from whatsapp_agent_premium.application.application_factory import (
    ClientAutomationApplicationFactory,
)
from whatsapp_agent_premium.application.settings_models import PremiumApplicationSettings


def test_plugin_scheduler_authentication_and_duplicate_report_protection(tmp_path, monkeypatch):
    monkeypatch.setenv("PREMIUM_API_TOKEN", "v" * 40)
    monkeypatch.setenv("PREMIUM_OPERATOR_TOKEN", "o" * 40)
    path = tmp_path / "feed.json"
    path.write_text(json.dumps({"tenant_id": "demo", "collected_at": "2026-01-01T00:00:00Z"}))
    config = PremiumApplicationSettings(
        database_path=str(tmp_path / "db"),
        output_dir=str(tmp_path / "reports"),
        tenants=[
            {
                "id": "demo",
                "name": "Demo",
                "sources": [{"kind": "json", "options": {"path": str(path)}}],
            }
        ],
    )
    client = TestClient(create_whatsapp_premium_api(ClientAutomationApplicationFactory(config)))
    url = "/tenants/demo/scheduled-reviews/daily"
    assert client.post(url).status_code == 401
    assert client.post(url, headers={"Authorization": "Bearer " + "v" * 40}).status_code == 401
    headers = {"Authorization": "Bearer " + "o" * 40}
    first = client.post(url, headers=headers)
    assert first.status_code == 200, first.text
    assert client.post(url, headers=headers).json()["id"] == first.json()["id"]
    assert client.post("/tenants/demo/scheduled-reviews/never", headers=headers).status_code == 422
