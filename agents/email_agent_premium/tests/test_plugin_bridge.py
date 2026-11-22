"""Public-contract checks for the boilerplate bridge, using isolated local state."""

from __future__ import annotations

import copy
import json
from datetime import UTC, datetime, timedelta
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from email_agent_premium.api import PremiumAPI
from email_agent_premium.config import ConfigLoader
from email_agent_premium.domain import CampaignBrief, Event, Message, Snapshot, TenantConfig
from email_agent_premium.factories import ApplicationFactory

EXAMPLES = Path(__file__).resolve().parents[1] / "examples"
PREFIX = "/v1/tenants/demo"


@pytest.mark.parametrize("platform", ["shopify", "wordpress"])
def test_platform_producer_snapshots_match_python_contract(platform):
    """Fixtures are emitted by the real PHP/TypeScript producer regression suites."""
    path = Path(__file__).parent / "fixtures" / "platform-snapshots" / f"{platform}.json"
    raw = json.loads(path.read_text())
    snapshot = Snapshot.model_validate(raw)
    customer_ids = {customer.id for customer in snapshot.customers}
    messages = {message.id: message for message in snapshot.messages}
    assert messages and snapshot.events
    assert all(message.customer_id in customer_ids for message in messages.values())
    for event in snapshot.events:
        if event.message_id:
            assert event.message_id in messages
            assert event.customer_id == messages[event.message_id].customer_id
    assert all("premium:" not in message.id for message in messages.values())
    assert "SECRET EMAIL BODY" not in path.read_text()
    if platform == "shopify":
        assert all(
            customer_id.startswith("gid://shopify/Customer/") for customer_id in customer_ids
        )
        assert not snapshot.coverage["customers"]
        assert not snapshot.coverage["orders"]
    else:
        assert all(customer_id.isdecimal() for customer_id in customer_ids)
        assert snapshot.products and snapshot.orders
        assert all(isinstance(order["total"], str) for order in raw["orders"])


def _shift_timestamps(value, delta):
    if isinstance(value, dict):
        return {key: _shift_timestamps(child, delta) for key, child in value.items()}
    if isinstance(value, list):
        return [_shift_timestamps(child, delta) for child in value]
    if isinstance(value, str):
        try:
            stamp = datetime.fromisoformat(value)
        except ValueError:
            return value
        if stamp.tzinfo:
            return (stamp + delta).isoformat()
    return value


@pytest.fixture
def bridge(tmp_path, monkeypatch):
    now = datetime.now(UTC) - timedelta(seconds=2)
    original = datetime(2026, 11, 20, 12, tzinfo=UTC)
    snapshot = _shift_timestamps(
        json.loads((EXAMPLES / "snapshot.json").read_text()), now - original
    )
    snapshot["customers"][0]["first_name"] = "Private Fixture Contact"
    snapshot_file = tmp_path / "snapshot.json"
    snapshot_file.write_text(json.dumps(snapshot))
    raw = json.loads((EXAMPLES / "config.json").read_text())
    raw["data_dir"] = str(tmp_path / "state")
    raw["tenants"][0]["sources"][0]["options"]["path"] = str(snapshot_file)
    raw["tenants"][0]["quiet_start"] = 0
    raw["tenants"][0]["quiet_end"] = 0
    other = copy.deepcopy(raw["tenants"][0])
    other["id"] = "other"
    for name in (
        "api_token_env",
        "read_token_env",
        "link_secret_env",
        "webhook_secret_env",
    ):
        other[name] = "OTHER_" + other.get(name, TenantConfig.model_fields[name].default)
    other_snapshot = {**snapshot, "tenant_id": "other"}
    other_file = tmp_path / "other-snapshot.json"
    other_file.write_text(json.dumps(other_snapshot))
    other["sources"][0]["options"]["path"] = str(other_file)
    raw["tenants"].append(other)
    config_path = tmp_path / "config.json"
    config_path.write_text(json.dumps(raw))
    monkeypatch.setenv("EMAIL_PREMIUM_API_TOKEN", "demo-private-operator-token")
    monkeypatch.setenv("EMAIL_PREMIUM_READ_TOKEN", "demo-private-viewer-token")
    monkeypatch.setenv("OTHER_EMAIL_PREMIUM_API_TOKEN", "other-private-operator-token")
    monkeypatch.setenv("OTHER_EMAIL_PREMIUM_READ_TOKEN", "other-private-viewer-token")
    monkeypatch.setenv(
        "EMAIL_PREMIUM_LINK_SECRET", "private-fixture-link-secret-with-more-than-32-bytes"
    )
    monkeypatch.setenv("RESEND_API_KEY", "private-fixture-provider-token-never-sent")
    monkeypatch.setenv("OPENAI_API_KEY", "private-fixture-openai-token-never-sent")
    config = ConfigLoader().load(config_path)
    factory = ApplicationFactory(config)
    app = factory.build("demo")
    client = TestClient(PremiumAPI(config, factory).app)
    return SimpleNamespace(
        config=config,
        config_path=config_path,
        factory=factory,
        app=app,
        client=client,
        now=now,
        snapshot_file=snapshot_file,
        operator={"Authorization": "Bearer demo-private-operator-token"},
        viewer={"Authorization": "Bearer demo-private-viewer-token"},
        other_operator={"Authorization": "Bearer other-private-operator-token"},
    )


def _brief():
    return CampaignBrief.model_validate_json((EXAMPLES / "brief.json").read_text())


def _draft(bridge, customers=None):
    return bridge.app.campaigns.draft(_brief(), customers or ["c1"], bridge.now)


def _request_body(operation):
    future = datetime.now(UTC) + timedelta(days=1)
    bodies = {
        "campaigns": {"brief": _brief().model_dump(mode="json"), "customer_ids": ["c1"]},
        "campaigns/draft/approve": {"actor": "verified-fixture-operator"},
        "run": {"cadence": "daily"},
        "journeys": {"create_drafts": False, "limit": 2},
        "settings": {"settings": {"daily_cap": 2}, "expected_revision": "not-current"},
        "sender-audit": {
            "domain_id": "11111111-1111-4111-8111-111111111111",
            "domain": "example.com",
        },
        "privacy/erase": {"customer_id": "c1", "confirm": "c1"},
        "privacy/erase-tenant": {"confirm": "demo"},
        "pause": {"reason": "disabled by verified fixture owner"},
        "resume": {"confirm": "demo"},
        "experiments": {
            "experiment_id": "api-experiment",
            "control_brief": _brief().model_dump(mode="json"),
            "variant_brief": _brief().model_dump(mode="json"),
            "customer_ids": ["c1"],
            "start": future.isoformat(),
            "end": (future + timedelta(days=7)).isoformat(),
        },
    }
    return bodies.get(operation, {})


@pytest.mark.parametrize(
    "operation",
    [
        "run",
        "campaigns",
        "campaigns/draft/preview",
        "campaigns/draft/approve",
        "campaigns/draft/queue",
        "campaigns/draft/cancel",
        "journeys",
        "experiments",
        "experiments/example/queue",
        "experiments/example/evaluate",
        "reports/example/send",
        "settings",
        "sender-audit",
        "privacy/erase",
        "privacy/retain",
        "privacy/erase-tenant",
        "pause",
        "resume",
        "worker",
    ],
)
def test_all_bridge_mutations_require_operator_credential(bridge, operation):
    url = PREFIX + "/" + operation
    body = _request_body(operation)
    assert bridge.client.post(url, json=body).status_code == 401
    assert bridge.client.post(url, json=body, headers=bridge.viewer).status_code == 401
    assert bridge.client.post(url, json=body, headers=bridge.other_operator).status_code == 401


@pytest.mark.parametrize("operation", ["audience", "campaigns", "experiments", "sync-state"])
def test_private_bridge_reads_reject_viewer_and_other_tenant(bridge, operation):
    url = PREFIX + "/" + operation
    assert bridge.client.get(url, headers=bridge.viewer).status_code == 401
    assert bridge.client.get(url, headers=bridge.other_operator).status_code == 401


def test_authorization_requires_exact_bearer_scheme(bridge):
    url = PREFIX + "/capabilities"
    for malformed in (
        "demo-private-operator-token",
        "Basic demo-private-operator-token",
        "Bearer ",
        "Bearer demo-private-operator-token trailing",
    ):
        assert bridge.client.get(url, headers={"Authorization": malformed}).status_code == 401
    response = bridge.client.get(url, headers=bridge.viewer)
    assert response.status_code == 200
    assert response.json()["feature"] == "email_agent_premium"
    assert response.json()["schema_version"] == 1


def test_dashboard_and_viewer_report_detail_exclude_audiences_and_credentials(bridge):
    draft = _draft(bridge)
    review = bridge.app.reviews.run("weekly", bridge.now)
    operator_report = bridge.client.get(
        PREFIX + "/reports/" + review["report_id"], headers=bridge.operator
    )
    assert operator_report.status_code == 200
    viewer_report = bridge.client.get(
        PREFIX + "/reports/" + review["report_id"], headers=bridge.viewer
    )
    assert viewer_report.status_code == 200
    dashboard = bridge.client.get(PREFIX + "/dashboard", headers=bridge.viewer)
    assert dashboard.status_code == 200
    payload = dashboard.json()
    assert payload["operations"]["drafts"] == 1
    assert payload["campaigns"][0]["id"] == draft.id
    for response in (dashboard, viewer_report):
        text = response.text
        for private in (
            "customer_ids",
            "customer1@example.com",
            "Private Fixture Contact",
            "private-fixture-provider-token",
            "private-fixture-openai-token",
            "private-operator-token",
            "private-viewer-token",
            "artifacts",
        ):
            assert private not in text
    assert not viewer_report.json().get("analysis", {}).get("recommendations")


def test_settings_reject_credential_overrides_use_cas_and_survive_restart(bridge):
    response = bridge.client.get(PREFIX + "/settings", headers=bridge.operator)
    assert response.status_code == 200
    original = response.json()
    assert original["revision"]
    for unsafe in ("sources", "api_token_env", "provider_key_env", "id", "currency"):
        rejected = bridge.client.post(
            PREFIX + "/settings",
            headers=bridge.operator,
            json={"settings": {unsafe: "untrusted"}, "expected_revision": original["revision"]},
        )
        assert rejected.status_code in {400, 422}
    saved = bridge.client.post(
        PREFIX + "/settings",
        headers=bridge.operator,
        json={
            "settings": {
                "daily_cap": 2,
                "weekly_cap": 4,
                "approved_facts": {"brand.story": "Approved changed story."},
            },
            "expected_revision": original["revision"],
        },
    )
    assert saved.status_code == 200
    assert saved.json()["settings"]["daily_cap"] == 2
    stale = bridge.client.post(
        PREFIX + "/settings",
        headers=bridge.operator,
        json={"settings": {"daily_cap": 3}, "expected_revision": original["revision"]},
    )
    assert stale.status_code == 409
    restarted_config = ConfigLoader().load(bridge.config_path)
    restarted = ApplicationFactory(restarted_config)
    assert restarted.build("demo").config.daily_cap == 2
    assert restarted.build("other").config.daily_cap == 1
    assert restarted.build("demo").config.approved_facts["brand.story"] == "Approved changed story."


def test_policy_setting_update_invalidates_existing_campaign_approval(bridge):
    draft = _draft(bridge)
    bridge.app.approvals.approve(draft, "verified-operator", bridge.now)
    original = bridge.client.get(PREFIX + "/settings", headers=bridge.operator).json()
    response = bridge.client.post(
        PREFIX + "/settings",
        headers=bridge.operator,
        json={"settings": {"daily_cap": 2}, "expected_revision": original["revision"]},
    )
    assert response.status_code == 200
    current = bridge.factory.build("demo")
    assert current.approvals.is_approved(current.campaigns.get(draft.id)) is False
    assert bridge.client.post(
        PREFIX + f"/campaigns/{draft.id}/queue", headers=bridge.operator
    ).status_code in {400, 409}


def test_audience_and_journey_endpoints_use_verified_data_without_sending(bridge):
    audience = bridge.client.get(PREFIX + "/audience", headers=bridge.operator)
    assert audience.status_code == 200
    data = audience.json()
    assert any(customer["id"] == "c1" for customer in data["customers"])
    assert any(
        customer["id"] == "c2" and customer["marketing_consent"] is False
        for customer in data["customers"]
    )
    assert data["products"]
    assert "customer1@example.com" not in audience.text
    assert isinstance(data["segments"], list)
    proposals = bridge.client.post(
        PREFIX + "/journeys", headers=bridge.operator, json={"create_drafts": False, "limit": 5}
    )
    assert proposals.status_code == 200
    assert len(proposals.json()) <= 5
    assert bridge.app.repository.outbox("demo") == []
    assert bridge.app.repository.list("demo", "message") == []


def test_campaign_preview_is_not_a_send_or_approval(bridge):
    draft = _draft(bridge)
    response = bridge.client.post(
        PREFIX + f"/campaigns/{draft.id}/preview", headers=bridge.operator
    )
    assert response.status_code == 200
    preview = response.json()
    assert preview["subject"] == draft.content.subject
    assert "Unsubscribe" in preview["html"]
    assert "{token}" not in preview["html"]
    assert bridge.app.repository.outbox("demo") == []
    assert bridge.app.repository.get("demo", "approval", draft.id) is None
    assert bridge.app.repository.list("demo", "message") == []


def test_sync_state_excludes_imported_dry_run_and_uncertain_message_rows(bridge):
    draft = _draft(bridge)
    bridge.app.approvals.approve(draft, "verified-operator", bridge.now)
    bridge.app.campaigns.queue(draft.id, bridge.now)
    row = bridge.app.repository.outbox("demo")[0]
    bridge.app.repository.finish_message(
        "demo", row["id"], "accepted", bridge.now, provider_id="owned-provider-id"
    )
    message = Message(
        id=row["id"],
        customer_id="c1",
        campaign_id=draft.id,
        sent_at=bridge.now,
        provider_id="owned-provider-id",
    )
    bridge.app.repository.put("demo", "message", message.id, message.model_dump(mode="json"))
    for identifier in ("imported-static-message", "not-an-accepted-receipt"):
        other = message.model_copy(update={"id": identifier, "provider_id": identifier})
        bridge.app.repository.put("demo", "message", identifier, other.model_dump(mode="json"))
    valid = Event(
        id="resend:owned",
        kind="delivered",
        occurred_at=bridge.now,
        customer_id="c1",
        message_id=message.id,
        campaign_id=draft.id,
        source="resend",
    )
    imported = valid.model_copy(
        update={"id": "static-import", "message_id": "imported-static-message", "source": "export"}
    )
    bridge.app.repository.record_event("demo", valid)
    bridge.app.repository.record_event("demo", imported)
    bridge.app.repository.suppress("demo", "c1", "complained")
    response = bridge.client.get(PREFIX + "/sync-state", headers=bridge.operator)
    assert response.status_code == 200
    state = response.json()
    assert [item["id"] for item in state["messages"]] == [message.id]
    assert [item["id"] for item in state["events"]] == [valid.id]
    assert state["suppressions"] == [{"customer_id": "c1", "reason": "complained"}]
    Message.model_validate(state["messages"][0])
    Event.model_validate(state["events"][0])
    assert "customer1@example.com" not in response.text
    assert "subject" not in response.text
    assert bridge.client.get(
        "/v1/tenants/other/sync-state", headers=bridge.other_operator
    ).json() == {"suppressions": [], "messages": [], "events": []}


def test_privacy_erasure_endpoint_is_confirmed_tenant_scoped_and_reimport_safe(bridge):
    bridge.app.snapshots.refresh(bridge.now)
    wrong = bridge.client.post(
        PREFIX + "/privacy/erase",
        headers=bridge.operator,
        json={"customer_id": "c1", "confirm": "other-customer"},
    )
    assert wrong.status_code in {400, 422}
    erased = bridge.client.post(
        PREFIX + "/privacy/erase",
        headers=bridge.operator,
        json={"customer_id": "c1", "confirm": "c1"},
    )
    assert erased.status_code == 200
    assert "c1" not in {item.id for item in bridge.app.snapshots.refresh(bridge.now).customers}
    assert "c1" in {
        item.id for item in bridge.factory.build("other").snapshots.refresh(bridge.now).customers
    }


def test_report_email_endpoint_uses_only_configured_contacts_and_dry_run(bridge):
    report = bridge.app.reviews.run("weekly", bridge.now)
    response = bridge.client.post(
        PREFIX + "/reports/" + report["report_id"] + "/send", headers=bridge.operator
    )
    assert response.status_code == 200
    assert response.json()["counts"] == {"dry_run": 1}
    assert bridge.app.repository.list("demo", "message") == []
    previews = list((bridge.config.data_dir / "previews" / "demo").glob("*.json"))
    assert len(previews) == 1
    assert json.loads(previews[0].read_text())["recipient"] == "owner@example.com"


def test_experiment_routes_keep_frozen_plan_and_holdout_unqueued(bridge, monkeypatch):
    start = datetime.now(UTC) + timedelta(hours=1)
    eligible = ["c1", *[f"c{i}" for i in range(4, 31)]]
    prepared = bridge.client.post(
        PREFIX + "/experiments",
        headers=bridge.operator,
        json={
            "experiment_id": "plugin-comparison",
            "control_brief": _brief().model_dump(mode="json"),
            "variant_brief": {**_brief().model_dump(mode="json"), "product_ids": ["p1"]},
            "customer_ids": eligible,
            "start": start.isoformat(),
            "end": (start + timedelta(days=7)).isoformat(),
        },
    )
    assert prepared.status_code == 200
    plan = prepared.json()
    listed = bridge.client.get(PREFIX + "/experiments", headers=bridge.operator)
    assert listed.status_code == 200
    assert len(listed.json()) == 1
    readback = bridge.client.get(PREFIX + "/experiments/plugin-comparison", headers=bridge.operator)
    assert readback.status_code == 200
    assert readback.json()["spec_digest"] == plan["spec_digest"]
    for draft_id in plan["draft_ids"].values():
        assert (
            bridge.client.post(
                PREFIX + f"/campaigns/{draft_id}/approve",
                headers=bridge.operator,
                json={"actor": "verified-plugin-owner"},
            ).status_code
            == 200
        )
    queued = bridge.client.post(
        PREFIX + "/experiments/plugin-comparison/queue", headers=bridge.operator
    )
    assert queued.status_code == 200
    rows = bridge.app.repository.outbox("demo")
    holdouts = {customer_id for customer_id, arm in plan["assignments"].items() if arm == "holdout"}
    assert not holdouts & {item["customer_id"] for item in rows}
    assert rows
    evaluated = bridge.client.post(
        PREFIX + "/experiments/plugin-comparison/evaluate", headers=bridge.operator
    )
    assert evaluated.status_code == 400  # The frozen observation window has not started.
    with monkeypatch.context() as clock_patch:

        class ObservationClock(datetime):
            @classmethod
            def now(cls, tz=None):
                return (start + timedelta(minutes=1)).astimezone(tz or UTC)

        clock_patch.setattr("email_agent_premium.plugin_api.datetime", ObservationClock)
        observed = bridge.client.post(
            PREFIX + "/experiments/plugin-comparison/evaluate", headers=bridge.operator
        )
    assert observed.status_code == 200
    assert observed.json()["status"] == "insufficient_data"
    assert observed.json()["results"] is None
    assert bridge.app.repository.list("demo", "message") == []


def test_snapshot_contract_forbids_private_unrecognized_fields():
    raw = json.loads((EXAMPLES / "snapshot.json").read_text())
    snapshot = Snapshot.model_validate(raw)
    assert snapshot.tenant_id == "demo"
    for unknown in ("api_token", "raw_incoming_messages", "workflow_html"):
        with pytest.raises(ValueError):
            Snapshot.model_validate({**raw, unknown: "should never be exported"})


def test_pause_stops_existing_worker_and_resume_requires_new_approval(bridge):
    class NoSubmission:
        is_dry_run = True
        calls = 0

        def send(self, envelope, idempotency_key):
            self.calls += 1
            raise AssertionError("a paused integration must not call a delivery provider")

    draft = _draft(bridge)
    bridge.app.approvals.approve(draft, "verified-operator", bridge.now)
    bridge.app.campaigns.queue(draft.id, bridge.now)
    provider = NoSubmission()
    bridge.app.worker.provider = provider
    paused = bridge.client.post(
        PREFIX + "/pause", headers=bridge.operator, json={"reason": "client disabled plugin"}
    )
    assert paused.status_code == 200
    assert paused.json()["status"] == "paused"
    bridge.app.worker.run(bridge.now + timedelta(seconds=3))
    assert provider.calls == 0
    assert bridge.app.repository.list("demo", "message") == []
    assert not any(row["status"] == "accepted" for row in bridge.app.repository.outbox("demo"))
    resumed = bridge.client.post(
        PREFIX + "/resume", headers=bridge.operator, json={"confirm": "demo"}
    )
    assert resumed.status_code == 200
    rebuilt = bridge.factory.build("demo")
    assert rebuilt.config.live_sending is False
    assert rebuilt.campaigns.get(draft.id).status == "draft"
    assert rebuilt.approvals.is_approved(rebuilt.campaigns.get(draft.id)) is False


def test_tenant_erasure_tombstone_blocks_late_record_and_outbox_writes(bridge):
    draft = _draft(bridge)
    bridge.app.repository.put("other", "marker", "retained", {"unchanged": True})
    mismatch = bridge.client.post(
        PREFIX + "/privacy/erase-tenant", headers=bridge.operator, json={"confirm": "other"}
    )
    assert mismatch.status_code in {400, 422}
    erased = bridge.client.post(
        PREFIX + "/privacy/erase-tenant", headers=bridge.operator, json={"confirm": "demo"}
    )
    assert erased.status_code == 200
    assert bridge.app.repository.get("demo", "tenant_erased", "active")
    assert bridge.app.repository.get("other", "marker", "retained") == {"unchanged": True}
    with pytest.raises(ValueError):
        bridge.app.repository.put("demo", "message", "late-write", {"customer_id": "c1"})
    late_event = Event(
        id="resend:late-after-tenant-erasure",
        kind="delivered",
        occurred_at=bridge.now,
        customer_id="c1",
        message_id="late-write",
        source="resend",
    )
    try:
        bridge.app.repository.record_event("demo", late_event)
    except ValueError:
        pass
    try:
        bridge.app.repository.enqueue(draft, bridge.now)
    except ValueError:
        pass
    assert bridge.app.repository.list("demo", "event") == []
    assert bridge.app.repository.outbox("demo") == []
    with pytest.raises(ValueError):
        bridge.app.snapshots.refresh(bridge.now)
    cannot_resume = bridge.client.post(
        PREFIX + "/resume", headers=bridge.operator, json={"confirm": "demo"}
    )
    assert cannot_resume.status_code in {400, 410}


def test_concurrent_settings_edits_accept_only_one_revision(bridge):
    from concurrent.futures import ThreadPoolExecutor

    original = bridge.client.get(PREFIX + "/settings", headers=bridge.operator).json()

    def update(cap):
        return bridge.client.post(
            PREFIX + "/settings",
            headers=bridge.operator,
            json={"settings": {"daily_cap": cap}, "expected_revision": original["revision"]},
        ).status_code

    with ThreadPoolExecutor(max_workers=2) as executor:
        statuses = list(executor.map(update, (2, 3)))
    assert sorted(statuses) == [200, 409]
    readback = bridge.client.get(PREFIX + "/settings", headers=bridge.operator).json()
    assert readback["settings"]["daily_cap"] in {2, 3}
    assert readback["revision"] != original["revision"]


def test_sync_state_limit_fails_instead_of_claiming_partial_history(bridge, monkeypatch):
    from email_agent_premium.bridge_services import PremiumFeedbackService

    bridge.app.repository.suppress("demo", "c1", "unsubscribed")
    bridge.app.repository.suppress("demo", "c4", "complained")
    monkeypatch.setattr(PremiumFeedbackService, "maximum_records", 1)
    response = bridge.client.get(PREFIX + "/sync-state", headers=bridge.operator)
    assert response.status_code in {400, 413}
    assert "suppressions" not in response.json()
    assert "private-operator-token" not in response.text
