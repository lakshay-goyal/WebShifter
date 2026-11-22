"""Offline end-to-end smoke tests through the shipped CLI and fixture contracts."""

import json
from datetime import UTC, datetime, timedelta
from pathlib import Path

from email_agent_premium.cli import CommandLineApplication
from email_agent_premium.config import ConfigLoader
from email_agent_premium.factories import ApplicationFactory
from email_agent_premium.privacy import PrivacyService

ROOT = Path(__file__).resolve().parents[1]
NOW = datetime(2026, 11, 20, 12, 5, tzinfo=UTC)


def isolated_config(tmp_path):
    data = json.loads((ROOT / "examples/config.json").read_text())
    data["data_dir"] = str(tmp_path / "var")
    for tenant in data["tenants"]:
        for source in tenant["sources"]:
            source["options"]["path"] = str(ROOT / "examples" / source["options"]["path"])
    path = tmp_path / "config.json"
    path.write_text(json.dumps(data))
    return path


def test_cli_reports_journeys_experiments_approvals_and_dry_run(tmp_path, monkeypatch, capsys):
    path = isolated_config(tmp_path)
    monkeypatch.setenv("EMAIL_PREMIUM_LINK_SECRET", "offline-only-link-secret-32-characters")
    cli = CommandLineApplication()

    def run(*arguments, now=NOW):
        result = cli.execute(["--config", str(path), "--now", now.isoformat(), *arguments])
        output = capsys.readouterr()
        assert result == 0, output.out + output.err
        return json.loads(output.out)["demo"]

    for cadence in ("daily", "weekly", "monthly"):
        report = run("run", cadence)
        assert report["status"] == "completed"
        for kind, artifact in report["artifacts"].items():
            assert Path(artifact).is_file(), kind
        assert run("run", cadence)["status"] == "already_completed"
    proposals = run("journeys", "--draft", "--limit", "5")
    assert len(proposals) == 5
    assert all(item["status"] == "draft" for item in proposals)
    assert {item["draft_id"] for item in run("journeys", "--draft", "--limit", "5")} == {
        item["draft_id"] for item in proposals
    }
    fixture = json.loads((ROOT / "examples/snapshot.json").read_text())
    audience = [
        customer["id"]
        for customer in fixture["customers"]
        if customer.get("marketing_consent") is True and not customer.get("suppressed")
    ]
    audience_file = tmp_path / "audience.json"
    audience_file.write_text(json.dumps(audience))
    record = run(
        "experiment-create",
        "smoke",
        "--control",
        str(ROOT / "examples/brief.json"),
        "--variant",
        str(ROOT / "examples/brief.json"),
        "--audience",
        str(audience_file),
        "--start",
        (NOW + timedelta(minutes=5)).isoformat(),
        "--end",
        (NOW + timedelta(days=7)).isoformat(),
    )
    assert set(record["draft_ids"]) == {"control", "variant"}
    assert record["assignments"]
    assert run("experiment-queue", "smoke")["queued"] == {}
    for identifier in record["draft_ids"].values():
        assert run("approve", identifier, "--actor", "offline smoke test")["digest"]
    queued = run("experiment-queue", "smoke")
    active = sum(arm != "holdout" for arm in record["assignments"].values())
    assert sum(queued["queued"].values()) == active
    assert run("worker", "--limit", "100", now=NOW + timedelta(minutes=10)) == {"dry_run": active}
    app = ApplicationFactory(ConfigLoader().load(path)).build("demo")
    assert app.repository.list("demo", "message") == []
    assert len(list((tmp_path / "var/previews/demo").glob("*"))) == active * 3
    holdout_ids = {
        identifier for identifier, arm in record["assignments"].items() if arm == "holdout"
    }
    assert not holdout_ids & {row["customer_id"] for row in app.repository.outbox("demo")}
    assert (
        run("experiment-evaluate", "smoke", now=NOW + timedelta(minutes=10))["status"]
        == "insufficient_data"
    )


def test_erasure_and_retention_cannot_be_undone_by_old_source_reimport(tmp_path):
    path = isolated_config(tmp_path)
    app = ApplicationFactory(ConfigLoader().load(path)).build("demo")
    initial = app.snapshots.refresh(NOW)
    assert any(customer.id == "c1" for customer in initial.customers)
    assert any(order.occurred_at < NOW - timedelta(days=7) for order in initial.orders)
    privacy = PrivacyService(app.repository, app.repository.path.parent)
    privacy.erase_customer("demo", "c1", NOW)
    refreshed = app.snapshots.refresh(NOW)
    assert not any(customer.id == "c1" for customer in refreshed.customers)
    assert not any(order.customer_id == "c1" for order in refreshed.orders)
    assert not any(event.customer_id == "c1" for event in refreshed.events)
    privacy.retain("demo", NOW, 7)
    reimported = app.snapshots.refresh(NOW)
    assert all(order.occurred_at >= NOW - timedelta(days=7) for order in reimported.orders)
    assert all(message.sent_at >= NOW - timedelta(days=7) for message in reimported.messages)
    assert all(event.occurred_at >= NOW - timedelta(days=7) for event in reimported.events)
    assert not any(customer.id == "c1" for customer in reimported.customers)
