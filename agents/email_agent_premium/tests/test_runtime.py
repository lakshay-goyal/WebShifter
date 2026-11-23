from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from email_agent_premium.api import PremiumAPI
from email_agent_premium.budget import AICallBudget
from email_agent_premium.config import ConfigLoader
from email_agent_premium.delivery import DeliveryRejected, DeliveryUncertain, RecipientLinkBuilder
from email_agent_premium.domain import CampaignBrief
from email_agent_premium.events import ProviderEventService
from email_agent_premium.factories import ApplicationFactory, ComponentRegistry
from email_agent_premium.privacy import PrivacyService

NOW = datetime(2026, 11, 20, 12, 5, tzinfo=UTC)
EXAMPLES = Path(__file__).resolve().parents[1] / "examples"


@pytest.fixture
def setup(tmp_path, monkeypatch):
    raw = json.loads((EXAMPLES / "config.json").read_text())
    raw["data_dir"] = str(tmp_path / "state")
    snapshot = json.loads((EXAMPLES / "snapshot.json").read_text())
    snapshot_file = tmp_path / "snapshot.json"
    snapshot_file.write_text(json.dumps(snapshot))
    raw["tenants"][0]["sources"][0]["options"]["path"] = str(snapshot_file)
    path = tmp_path / "config.json"
    path.write_text(json.dumps(raw))
    config = ConfigLoader().load(path)
    monkeypatch.setenv("EMAIL_PREMIUM_LINK_SECRET", "test-signing-secret-at-least-thirty-two-bytes")
    factory = ApplicationFactory(config)
    return config, factory, factory.build("demo"), snapshot_file


def draft_for(app, audience=None, kind="newsletter"):
    brief = CampaignBrief.model_validate_json((EXAMPLES / "brief.json").read_text())
    brief.kind = kind
    return app.campaigns.draft(brief, audience or ["c1"], NOW)


def approved(app, audience=None, kind="newsletter"):
    draft = draft_for(app, audience, kind)
    app.approvals.approve(draft, "test operator", NOW)
    app.campaigns.queue(draft.id, NOW)
    return app.campaigns.get(draft.id)


def test_graph_daily_weekly_and_job_deduplication(setup):
    _, _, app, _ = setup
    result = app.reviews.run("weekly", NOW)
    assert result["status"] == "completed"
    payload = json.loads(Path(result["artifacts"]["json"]).read_text())
    assert payload["analysis"]["metrics"]["sent"] > 0
    assert payload["insights"]["model"] == "offline"
    assert app.reviews.run("weekly", NOW)["status"] == "already_completed"
    daily = app.reviews.run("daily", NOW)
    assert (
        json.loads(Path(daily["artifacts"]["json"]).read_text())["insights"]["model"]
        == "deterministic"
    )


def test_draft_approval_is_bound_to_content_audience_and_configuration(setup):
    _, _, app, _ = setup
    draft = draft_for(app)
    with pytest.raises(ValueError):
        app.campaigns.queue(draft.id, NOW)
    app.approvals.approve(draft, "operator", NOW)
    assert app.approvals.is_approved(app.campaigns.get(draft.id))
    draft.content.subject = "Changed after review"
    assert not app.approvals.is_approved(draft)
    draft = app.campaigns.get(draft.id)
    app.config.sender = "different@example.com"
    assert not app.approvals.is_approved(draft)


def test_queue_idempotent_and_dry_run_cannot_report_sent(setup):
    _, _, app, _ = setup
    draft = approved(app, ["c1", "c2", "c3", "c4"])
    assert app.campaigns.queue(draft.id, NOW) == 0
    result = app.worker.run(NOW)
    assert result == {"dry_run": 2, "skipped": 2}
    assert app.repository.list("demo", "message") == []
    assert len(list((app.repository.path.parent / "previews" / "demo").glob("*.html"))) == 2
    assert app.worker.run(NOW) == {}


@pytest.mark.parametrize(
    "change,reason",
    [
        ("consent", "consent"),
        ("freshness", "stale"),
        ("coverage", "send ledger"),
        ("stock", "Product"),
        ("cancelled", "approval"),
    ],
)
def test_send_time_rechecks_source_and_approval(setup, change, reason):
    _, _, app, file = setup
    campaign = approved(app)
    data = json.loads(file.read_text())
    if change == "consent":
        data["customers"][0]["marketing_consent"] = False
    elif change == "freshness":
        data["collected_at"] = "2026-11-01T00:00:00Z"
    elif change == "coverage":
        data["coverage"]["messages"] = False
    elif change == "stock":
        data["products"][2]["inventory"] = 0
    else:
        app.campaigns.cancel(campaign.id)
    file.write_text(json.dumps(data))
    assert app.worker.run(NOW) == {"skipped": 1}
    assert reason.casefold() in app.repository.outbox("demo")[0]["error"].casefold()


class FakeProvider:
    is_dry_run = False

    def __init__(self, error=None):
        self.error = error
        self.calls = 0

    def send(self, envelope, idempotency_key):
        self.calls += 1
        if self.error:
            raise self.error
        return f"provider-{idempotency_key}"


def test_uncertain_submission_not_retried_and_blocks_other_campaign(setup):
    _, _, app, _ = setup
    app.config.live_sending = True
    approved(app)
    app.worker.provider = FakeProvider(DeliveryUncertain("ambiguous"))
    assert app.worker.run(NOW) == {"uncertain": 1}
    assert app.worker.run(NOW + timedelta(minutes=5)) == {}
    approved(app)
    assert app.worker.run(NOW + timedelta(minutes=5)) == {"skipped": 1}
    assert app.worker.provider.calls == 1


def test_definite_transient_rejection_gets_at_most_three_attempts(setup):
    _, _, app, _ = setup
    app.config.live_sending = True
    approved(app)
    provider = FakeProvider(DeliveryRejected("rate limited", retryable=True))
    app.worker.provider = provider
    assert app.worker.run(NOW) == {"pending": 1}
    assert app.worker.run(NOW + timedelta(minutes=2)) == {"pending": 1}
    assert app.worker.run(NOW + timedelta(minutes=10)) == {"failed": 1}
    assert app.worker.run(NOW + timedelta(minutes=20)) == {}
    assert provider.calls == 3


def test_live_receipts_and_daily_cap_include_same_mailbox(setup):
    _, _, app, file = setup
    app.config.live_sending = True
    data = json.loads(file.read_text())
    data["customers"][3]["email"] = data["customers"][0]["email"]
    file.write_text(json.dumps(data))
    approved(app, ["c1", "c4"])
    app.worker.provider = FakeProvider()
    result = app.worker.run(NOW)
    assert result == {"accepted": 1, "pending": 1}
    assert len(app.repository.list("demo", "message")) == 1


def test_recovery_cancels_purchase_after_trigger_before_draft(
    setup,
):
    _, _, app, file = setup
    data = json.loads(file.read_text())
    data["events"].append(
        {
            "id": "abandon",
            "kind": "cart.abandoned",
            "customer_id": "c1",
            "occurred_at": "2026-11-19T07:00:00Z",
        }
    )
    file.write_text(json.dumps(data))
    approved(app, kind="cart_recovery")
    assert app.worker.run(NOW) == {"skipped": 1}
    assert "purchase" in app.repository.outbox("demo")[0]["error"]


def test_worker_lease_excludes_parallel_runner(setup):
    _, _, app, _ = setup
    approved(app)
    with app.repository.lease("demo", "worker-lease", NOW) as acquired:
        assert acquired
        assert app.worker.run(NOW) == {"already_running": 1}
    assert app.worker.run(NOW) == {"dry_run": 1}


def test_signed_events_are_deduped_correlated_and_suppress(setup):
    _, _, app, _ = setup
    app.config.live_sending = True
    approved(app)
    app.worker.provider = FakeProvider()
    app.worker.run(NOW)
    row = app.repository.outbox("demo")[0]
    events = ProviderEventService(app.repository)
    payload = {
        "type": "email.complained",
        "created_at": NOW.isoformat(),
        "data": {"email_id": row["provider_id"]},
    }
    assert events.ingest("demo", "evt", payload) == "recorded"
    assert events.ingest("demo", "evt", payload) == "duplicate"
    assert app.repository.get("demo", "suppression", "c1")
    assert events.ingest("other", "evt", payload) == "awaiting_correlation"
    assert not app.repository.get("other", "suppression", "c1")


def test_local_erasure_prevents_reimport_and_removes_previews_reports(setup):
    _, _, app, _ = setup
    app.reviews.run("weekly", NOW)
    campaign = approved(app)
    app.worker.run(NOW)
    privacy = PrivacyService(app.repository, app.repository.path.parent)
    privacy.erase_customer("demo", "c1", NOW)
    snapshot = app.snapshots.refresh(NOW)
    assert "c1" not in {customer.id for customer in snapshot.customers}
    assert not any(order.customer_id == "c1" for order in snapshot.orders)
    assert not app.repository.get("demo", "draft", campaign.id)
    assert app.repository.list("demo", "report") == []
    assert not (app.repository.path.parent / "previews" / "demo").exists()


def test_ai_budget_atomic_limit_and_tenant_independence(setup):
    _, _, app, _ = setup
    app.config.monthly_ai_call_limit = 1
    budget = AICallBudget(app.config, app.repository)
    budget.reserve("review")
    with pytest.raises(ValueError, match="allowance"):
        budget.reserve("campaign")
    assert app.repository.list("other", "ai_budget") == []


def test_api_auth_tenant_scope_preferences_and_webhook_verification(setup, monkeypatch):
    config, factory, app, _ = setup
    monkeypatch.setenv("EMAIL_PREMIUM_API_TOKEN", "operator-token")
    monkeypatch.setenv("EMAIL_PREMIUM_READ_TOKEN", "viewer-token")
    client = TestClient(PremiumAPI(config, factory).app)
    assert client.get("/healthz").status_code == 200
    assert client.get("/v1/tenants/demo/reports").status_code == 401
    headers = {"Authorization": "Bearer viewer-token"}
    assert client.get("/v1/tenants/demo/reports", headers=headers).status_code == 200
    assert client.post("/v1/tenants/demo/worker", headers=headers).status_code == 401
    assert client.get("/v1/tenants/other/reports", headers=headers).status_code == 404
    assert client.post("/v1/webhooks/resend/demo", json={}).status_code == 401
    app.snapshots.refresh(NOW)
    token = RecipientLinkBuilder("test-signing-secret-at-least-thirty-two-bytes").token(
        "demo", "customer1@example.com"
    )
    url = "/v1/unsubscribe/demo?token=" + token
    assert client.get(url).status_code == 200
    assert not app.repository.get("demo", "suppression", "c1")
    assert client.post(url).status_code == 200
    assert app.repository.get("demo", "suppression", "c1")
    assert client.get("/v1/preferences/demo?token=bad").status_code == 400


def test_factory_accepts_new_component_without_orchestrator_change():
    registry = ComponentRegistry()
    registry.register("custom", lambda value: {"custom": value})
    assert registry.create("custom", 42) == {"custom": 42}
    with pytest.raises(ValueError):
        registry.register("custom", lambda: None)
    with pytest.raises(ValueError):
        registry.create("missing")


def test_valid_signed_webhook_and_early_receipt_reconciliation(setup, monkeypatch):
    import base64

    from standardwebhooks import Webhook

    config, factory, app, _ = setup
    app.config.live_sending = True
    approved(app)
    row = app.repository.outbox("demo")[0]
    expected_provider_id = "provider-" + row["id"]
    payload = {
        "type": "email.delivered",
        "created_at": NOW.isoformat(),
        "data": {"email_id": expected_provider_id},
    }
    service = ProviderEventService(app.repository)
    assert service.ingest("demo", "early", payload) == "awaiting_correlation"
    app.worker.provider = FakeProvider()
    assert app.worker.run(NOW) == {"accepted": 1}
    assert service.reconcile("demo") == 0
    assert app.repository.get("demo", "event", "resend:early")["message_id"] == row["id"]
    secret = "whsec_" + base64.b64encode(b"test-webhook-secret-with-32-bytes").decode()
    monkeypatch.setenv("RESEND_WEBHOOK_SECRET", secret)
    actual_now = datetime.now(UTC)
    body = json.dumps({**payload, "type": "email.complained"})
    headers = {
        "webhook-id": "signed-event",
        "webhook-timestamp": str(int(actual_now.timestamp())),
        "webhook-signature": Webhook(secret).sign("signed-event", actual_now, body),
    }
    client = TestClient(PremiumAPI(config, factory).app)
    response = client.post("/v1/webhooks/resend/demo", content=body, headers=headers)
    assert response.status_code == 200
    assert response.json()["status"] == "recorded"
    assert (
        client.post("/v1/webhooks/resend/demo", content=body, headers=headers).json()["status"]
        == "duplicate"
    )
    assert app.repository.get("demo", "suppression", "c1")


def test_accepted_content_retains_version_and_nonpersonal_tracking_ids(setup):
    from urllib.parse import parse_qs, urlsplit

    from email_agent_premium.links import CampaignLinkService

    _, _, app, _ = setup
    app.config.live_sending = True
    draft = approved(app)
    app.worker.provider = FakeProvider()
    app.worker.run(NOW)
    row = app.repository.outbox("demo")[0]
    message = app.repository.get("demo", "message", row["id"])
    archive = app.repository.get("demo", "sent_content", row["id"])
    assert message["template_version"] == app.approvals.digest(draft)
    assert archive["template_version"] == message["template_version"]
    assert "utm_campaign=" + draft.id in archive["envelope"]["html"]
    tagged = CampaignLinkService().tag(
        "https://example.com/p?variant=1#detail", draft.id, row["id"], "p1"
    )
    assert urlsplit(tagged).fragment == "detail"
    assert parse_qs(urlsplit(tagged).query)["variant"] == ["1"]
    assert "customer1" not in tagged


def test_old_consent_feedback_still_suppresses_after_retention(setup):
    from email_agent_premium.domain import Event

    _, _, app, _ = setup
    app.privacy.retain("demo", NOW, 14)
    old = Event(
        id="old-complaint",
        kind="complained",
        occurred_at=NOW - timedelta(days=30),
        customer_id="c1",
    )
    assert app.repository.record_event("demo", old) is False
    assert app.repository.get("demo", "suppression", "c1")
    assert app.repository.get("demo", "event", old.id) is None
