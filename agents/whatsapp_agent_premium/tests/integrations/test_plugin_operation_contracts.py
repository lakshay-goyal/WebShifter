import json
from pathlib import Path

from whatsapp_agent_premium.api.api_application import create_whatsapp_premium_api
from whatsapp_agent_premium.application.application_factory import (
    ClientAutomationApplicationFactory,
)
from whatsapp_agent_premium.application.settings_models import PremiumApplicationSettings


def test_every_shared_dashboard_operation_has_a_real_authenticated_api_route(tmp_path):
    config = PremiumApplicationSettings(
        database_path=str(tmp_path / "db"),
        tenants=[
            {
                "id": "client",
                "name": "Client",
                "sources": [{"kind": "json", "options": {"path": "unused"}}],
            }
        ],
    )
    schema = create_whatsapp_premium_api(ClientAutomationApplicationFactory(config)).openapi()
    catalog = json.loads(
        (
            Path(__file__).parents[2] / "integrations/boilerplates/premium-operation-catalog.json"
        ).read_text()
    )
    assert len({item["id"] for item in catalog}) == len(catalog)
    for operation in catalog:
        path = "/tenants/{tenant_id}/" + operation["path"]
        if "scheduled-reviews/" in path:
            path = path.rsplit("/", 1)[0] + "/{cadence}"
        route = schema["paths"][path][operation["method"].lower()]
        assert any(parameter["name"] == "authorization" for parameter in route["parameters"])
        assert not operation["path"].startswith("/")
