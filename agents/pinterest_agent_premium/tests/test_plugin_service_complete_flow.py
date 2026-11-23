import json
import time
from datetime import UTC, datetime, timedelta
from pathlib import Path

from fastapi.testclient import TestClient

from pinterest_agent_premium.http_service.pinterest_agent_http_application import (
    PinterestAgentHttpApplicationFactory,
)
from pinterest_agent_premium.http_service.tenant_connection_configuration import (
    PinterestServiceConfiguration,
)


def test_real_service_report_approval_pause_and_dry_run(tmp_path, monkeypatch):
    root = Path(__file__).parents[1]
    now = datetime.now(UTC)
    if "premium" == "launch":
        config = json.loads((root / "examples/merchant-config.json").read_text())
        config["merchant"]["tenant_id"] = "merchant-one"
        catalog = json.loads((root / "examples/merchant-catalog.json").read_text())
        catalog["tenant_id"] = "merchant-one"
        catalog["collected_at"] = now.isoformat()
        (tmp_path / "catalog.json").write_text(json.dumps(catalog))
        research = json.loads((root / "examples/keyword-research.json").read_text())
        if isinstance(research, list):
            for item in research:
                item["observed_at"] = (now - timedelta(days=1)).isoformat()
        (tmp_path / "research.json").write_text(json.dumps(research))
        config.update(
            catalog_path=str(tmp_path / "catalog.json"),
            research_path=str(tmp_path / "research.json"),
            output_directory=str(tmp_path / "handoff"),
            publishing_database_path=str(tmp_path / "publish.sqlite3"),
        )
    else:
        config = json.loads((root / "examples/config.json").read_text())
        snapshot = json.loads((root / "examples/merchant_snapshot.json").read_text())
        snapshot["tenant_id"] = "merchant-one"
        snapshot["collected_at"] = now.isoformat()
        for product in snapshot["products"]:
            product["landing_page_verified_at"] = now.isoformat()
        (tmp_path / "snapshot.json").write_text(json.dumps(snapshot))
        config.update(
            tenant_id="merchant-one",
            snapshot_path=str(tmp_path / "snapshot.json"),
            database_path=str(tmp_path / "publish.sqlite3"),
            report_directory=str(tmp_path / "reports"),
        )
    (tmp_path / "config.json").write_text(json.dumps(config))
    monkeypatch.setenv("INTEGRATION_VIEWER", "viewer-" + "v" * 40)
    monkeypatch.setenv("INTEGRATION_OPERATOR", "operator-" + "o" * 40)
    bindings = PinterestServiceConfiguration.model_validate(
        {
            "tenants": [
                {
                    "tenant_id": "merchant-one",
                    "configuration_path": str(tmp_path / "config.json"),
                    "state_directory": str(tmp_path / "state"),
                    "viewer_token_environment": "INTEGRATION_VIEWER",
                    "operator_token_environment": "INTEGRATION_OPERATOR",
                }
            ]
        }
    )
    client = TestClient(PinterestAgentHttpApplicationFactory(bindings).create_http_application())

    def command(name, payload, key):
        response = client.post(
            "/v1/tenants/merchant-one/commands/" + name,
            json={"actor": "verified-owner", **payload},
            headers={"Authorization": "Bearer operator-" + "o" * 40, "Idempotency-Key": key},
        )
        assert response.status_code == 200, response.text
        return response.json()

    action = "prepare" if "premium" == "launch" else "review"
    result = command(
        action, {} if "premium" == "launch" else {"cadence": "weekly"}, "integration_prepare_0001"
    )
    assert result["ok"], result
    dashboard = client.get(
        "/v1/tenants/merchant-one/dashboard", headers={"Authorization": "Bearer viewer-" + "v" * 40}
    ).json()
    assert dashboard["tenant_id"] == "merchant-one" and dashboard["mode"] == "premium"
    assert dashboard["publication_mode"] == "dry_run" and dashboard["handoff_files"]
    draft = dashboard["drafts"][0]
    identifier = draft["pin_id"] if "premium" == "launch" else draft["draft_id"]
    assert command("pause", {}, "integration_pause_0001")["ok"]
    paused = command(
        action, {} if "premium" == "launch" else {"cadence": "daily"}, "integration_paused_0001"
    )
    assert not paused["ok"]
    assert command("resume", {}, "integration_resume_0001")["ok"]
    schedule = datetime.now(UTC) + timedelta(milliseconds=150)
    approved = command(
        "approve-pin",
        {
            "identifier": identifier,
            "publish_at": schedule.isoformat(),
            "expires_at": (schedule + timedelta(days=1)).isoformat(),
        },
        "integration_approve_0001",
    )
    assert approved["ok"], approved
    time.sleep(0.2)
    publication = command(
        "publish-pin" if "premium" == "launch" else "worker",
        {"identifier": identifier} if "premium" == "launch" else {"limit": 1},
        "integration_publish_0001",
    )
    assert publication["ok"], publication
    dashboard = client.get(
        "/v1/tenants/merchant-one/dashboard", headers={"Authorization": "Bearer viewer-" + "v" * 40}
    ).json()
    assert any((job.get("state") or job.get("status")) == "dry_run" for job in dashboard["jobs"])
    if "premium" == "premium":
        report_id = dashboard["reports"][0]["id"]
        report = client.get(
            f"/v1/tenants/merchant-one/reports/{report_id}",
            headers={"Authorization": "Bearer viewer-" + "v" * 40},
        )
        assert report.status_code == 200 and report.json()["tenant_id"] == "merchant-one"
