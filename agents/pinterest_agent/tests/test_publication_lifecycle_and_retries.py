import json
import random
from datetime import UTC, datetime, timedelta

import httpx
import pytest
from conftest import NOW

from pinterest_agent.application_factories.pinterest_launch_application_factory import (
    PinterestLaunchApplicationFactory,
)
from pinterest_agent.feature_services.rate_limit_retry_policy import (
    RateLimitRetryPolicy,
    parse_retry_after_seconds,
)
from pinterest_agent.infrastructure_adapters.pinterest_api_v5_pin_publisher import (
    PinterestApiV5PinPublisher,
)


def approve(application, pin_id, start=NOW, hours=24):
    return application.publication_service.approve_individually_selected_pin(
        pin_id, "merchant", start, start + timedelta(hours=hours), NOW
    )


def reservations(configuration):
    import sqlite3

    with sqlite3.connect(configuration.publishing_database_path) as connection:
        return connection.execute("SELECT pin_id FROM publication_media_reservations").fetchall()


def live_configuration(configuration):
    values = configuration.model_dump(mode="json")
    values["merchant"].update(
        pinterest_account_username="merchant",
        setup_evidence=[
            {
                "task_id": task,
                "status": "verified",
                "evidence_reference": "synthetic-check",
                "verified_at": (NOW - timedelta(hours=1)).isoformat(),
            }
            for task in ("business_account", "publishing_access", "landing_page_test")
        ],
    )
    values.update(publication_mode="live", live_publication_enabled=True)
    return type(configuration).model_validate(values)


class FakeTokens:
    def __init__(self):
        self.refreshes = 0

    def read_access_token(self, force_refresh=False):
        if force_refresh:
            self.refreshes += 1
        return f"token-{self.refreshes}"

    def read_token_health(self):
        return {"status": "healthy", "source": "oauth"}


def live_application(configuration, handler, tokens=None):
    return PinterestLaunchApplicationFactory(
        live_configuration(configuration),
        token_provider=tokens or FakeTokens(),
        pinterest_http_client=httpx.Client(transport=httpx.MockTransport(handler)),
    ).build_application()


def pinterest_handler(post_responses, calls=None):
    responses = list(post_responses)

    def handler(request):
        if calls is not None:
            calls.append((request.method, request.url.path, request.headers.get("authorization")))
        if request.url.path.endswith("/user_account"):
            return httpx.Response(200, json={"username": "merchant"})
        if "/boards/" in request.url.path:
            return httpx.Response(200, json={"owner": {"username": "merchant"}})
        return responses.pop(0) if len(responses) > 1 else responses[0]

    return handler


# 1. Lockout fix -------------------------------------------------------------------------


def test_price_change_rejection_releases_reservation_and_allows_redraft(
    application, prepared_pin, configuration
):
    approve(application, prepared_pin.pin_id)
    values = json.loads(configuration.catalog_path.read_text())
    values["products"][0]["price"] = "159.00"
    configuration.catalog_path.write_text(json.dumps(values))
    outcome = application.publication_service.publish_due_selected_pin(prepared_pin.pin_id, NOW)
    assert outcome.status == "rejected"
    assert reservations(configuration) == []
    redrafted = application.launch_workflow.prepare_launch_handoff(NOW)["result"].pin_drafts[0]
    assert redrafted.pin_id != prepared_pin.pin_id
    approve(application, redrafted.pin_id)
    published = application.publication_service.publish_due_selected_pin(redrafted.pin_id, NOW)
    assert published.status == "dry_run"


def test_rejected_pin_can_be_reapproved_and_keeps_history(application, prepared_pin, configuration):
    approve(application, prepared_pin.pin_id)
    changed = configuration.model_copy(update={"max_catalog_age_hours": 100})
    app = PinterestLaunchApplicationFactory(changed).build_application()
    assert app.publication_service.publish_due_selected_pin(prepared_pin.pin_id, NOW).status == (
        "rejected"
    )
    approve(app, prepared_pin.pin_id)
    assert app.publication_service.publish_due_selected_pin(prepared_pin.pin_id, NOW).status == (
        "dry_run"
    )


def test_expired_approval_is_marked_and_released_on_claim(application, prepared_pin, configuration):
    approve(application, prepared_pin.pin_id)
    with pytest.raises(ValueError, match="expired"):
        application.publication_service.publish_due_selected_pin(
            prepared_pin.pin_id, NOW + timedelta(days=2)
        )
    status = application.publication_repository.read_publication_status(
        prepared_pin.tenant_id, prepared_pin.pin_id
    )
    assert status["state"] == "expired"
    assert reservations(configuration) == []
    approve(application, prepared_pin.pin_id)  # Re-approval is allowed after expiry.


def test_expiry_sweep_releases_reservations(application, prepared_pin, configuration):
    approve(application, prepared_pin.pin_id, hours=1)
    expired = application.publication_repository.expire_lapsed_approvals(
        prepared_pin.tenant_id, NOW + timedelta(hours=2)
    )
    assert expired == [prepared_pin.pin_id]
    assert reservations(configuration) == []


def test_rate_limit_exhaustion_becomes_rejected_and_releases(configuration):
    app = live_application(
        configuration, pinterest_handler([httpx.Response(429, headers={"Retry-After": "5"})])
    )
    pin = app.launch_workflow.prepare_launch_handoff(NOW)["result"].pin_drafts[0]
    approve(app, pin.pin_id, hours=1)
    first = app.publication_service.publish_due_selected_pin(pin.pin_id, NOW)
    assert first.status == "rate_limited" and first.next_attempt_at > NOW
    assert reservations(configuration)
    # A retry past the approval window cannot be scheduled: terminal, released.
    later = first.next_attempt_at
    app.publication_service.retry_policy = RateLimitRetryPolicy(max_attempts=2)
    second = app.publication_service.publish_due_selected_pin(pin.pin_id, later)
    assert second.status == "rejected"
    assert "retry budget" in second.message
    assert reservations(configuration) == []


# 2. 429 handling ------------------------------------------------------------------------


def test_429_is_retryable_and_honours_retry_after(configuration):
    calls = []
    app = live_application(
        configuration,
        pinterest_handler(
            [
                httpx.Response(429, headers={"Retry-After": "900"}),
                httpx.Response(201, json={"id": "987654321"}),
            ],
            calls,
        ),
    )
    pin = app.launch_workflow.prepare_launch_handoff(NOW)["result"].pin_drafts[0]
    approve(app, pin.pin_id)
    outcome = app.publication_service.publish_due_selected_pin(pin.pin_id, NOW)
    assert outcome.status == "rate_limited"
    assert outcome.retry_after_seconds == 900
    assert outcome.next_attempt_at >= NOW + timedelta(seconds=900)
    status = app.publication_repository.read_publication_status(pin.tenant_id, pin.pin_id)
    assert status["state"] == "rate_limited" and status["attempt_count"] == 1
    with pytest.raises(ValueError, match="rate limited until"):
        app.publication_service.publish_due_selected_pin(pin.pin_id, NOW + timedelta(seconds=60))
    assert app.publication_repository.list_due_pin_ids(pin.tenant_id, NOW, 10) == []
    retry_at = outcome.next_attempt_at
    assert app.publication_repository.list_due_pin_ids(pin.tenant_id, retry_at, 10) == [pin.pin_id]
    published = app.publication_service.publish_due_selected_pin(pin.pin_id, retry_at)
    assert published.status == "published" and published.provider_pin_id == "987654321"
    assert [call[0] for call in calls].count("POST") == 2


def test_backoff_is_bounded_exponential_with_jitter():
    policy = RateLimitRetryPolicy(6, 60, 3600, random.Random(7))
    delays = [policy.calculate_delay_seconds(attempt, None) for attempt in range(1, 9)]
    assert all(30 <= delay <= 3600 for delay in delays)
    assert delays[0] <= 60 and delays[-1] >= 1800
    assert policy.calculate_delay_seconds(1, 7200) == 7200  # Retry-After is a floor.
    assert policy.schedule_next_attempt(6, None, NOW, NOW + timedelta(days=1)) is None


def test_retry_after_http_date_is_parsed():
    now = datetime(2026, 11, 22, 1, tzinfo=UTC)
    assert parse_retry_after_seconds("Sun, 22 Nov 2026 01:02:00 GMT", now) == 120
    assert parse_retry_after_seconds("garbage", now) is None
    assert parse_retry_after_seconds("999999", now) == 86400


def test_preflight_429_reports_rate_limit_without_post(prepared_pin, application):
    calls = []

    def handler(request):
        calls.append(request.method)
        return httpx.Response(429, headers={"Retry-After": "30"})

    merchant = application.launch_workflow.configuration.merchant.model_copy(
        update={"pinterest_account_username": "merchant"}
    )
    publisher = PinterestApiV5PinPublisher(
        FakeTokens(), httpx.Client(transport=httpx.MockTransport(handler))
    )
    outcome = publisher.publish_selected_pin(prepared_pin, merchant)
    assert outcome.status == "rate_limited" and outcome.retry_after_seconds == 30
    assert "POST" not in calls


def test_401_refreshes_token_once_and_repeats(prepared_pin, application):
    seen = []

    def handler(request):
        seen.append(request.headers["authorization"])
        if request.headers["authorization"] == "Bearer token-0":
            return httpx.Response(401)
        if request.url.path.endswith("/user_account"):
            return httpx.Response(200, json={"username": "merchant"})
        if "/boards/" in request.url.path:
            return httpx.Response(200, json={"owner": {"username": "merchant"}})
        return httpx.Response(201, json={"id": "123"})

    tokens = FakeTokens()
    merchant = application.launch_workflow.configuration.merchant.model_copy(
        update={"pinterest_account_username": "merchant"}
    )
    publisher = PinterestApiV5PinPublisher(
        tokens, httpx.Client(transport=httpx.MockTransport(handler))
    )
    assert publisher.publish_selected_pin(prepared_pin, merchant).status == "published"
    assert tokens.refreshes == 1 and seen[0] == "Bearer token-0"


# Stale product events -------------------------------------------------------------------


def test_product_event_marks_changed_drafts_stale_and_releases(
    application, prepared_pin, configuration
):
    approve(application, prepared_pin.pin_id)
    unchanged = application.product_change_service.reconcile_product_event(
        {"type": "product.updated", "product_ids": [prepared_pin.product_id]}, NOW
    )
    assert unchanged["unchanged"] == [prepared_pin.pin_id] and reservations(configuration)
    values = json.loads(configuration.catalog_path.read_text())
    values["products"][0]["in_stock"] = False
    configuration.catalog_path.write_text(json.dumps(values))
    result = application.product_change_service.reconcile_product_event(
        {"type": "product.out_of_stock", "product_ids": [prepared_pin.product_id]}, NOW
    )
    assert result["stale"] == [prepared_pin.pin_id] and result["feed_refreshed"]
    assert reservations(configuration) == []
    with pytest.raises(ValueError, match="state: stale"):
        application.publication_service.publish_due_selected_pin(prepared_pin.pin_id, NOW)


def test_live_pin_of_unavailable_product_queues_withdraw_for_operator(configuration):
    calls = []
    app = live_application(
        configuration, pinterest_handler([httpx.Response(201, json={"id": "555"})], calls)
    )
    pin = app.launch_workflow.prepare_launch_handoff(NOW)["result"].pin_drafts[0]
    approve(app, pin.pin_id)
    assert app.publication_service.publish_due_selected_pin(pin.pin_id, NOW).status == "published"
    result = app.product_change_service.reconcile_product_event(
        {"type": "product.deleted", "product_ids": [pin.product_id]}, NOW
    )
    [action_id] = result["queued_live_actions"]
    assert all(method != "DELETE" for method, *_ in calls)  # Not applied automatically.
    actions = app.publication_repository.list_live_pin_actions(pin.tenant_id)
    assert actions[0]["action"] == "withdraw" and actions[0]["provider_pin_id"] == "555"
    calls.clear()
    outcome = app.publication_service.apply_live_pin_action(action_id, NOW)
    assert outcome.status == "applied"
    assert ("DELETE", "/v5/pins/555") == calls[-1][:2]
    status = app.publication_repository.read_publication_status(pin.tenant_id, pin.pin_id)
    assert status["state"] == "stale"


def test_changed_live_product_queues_copy_update(configuration):
    app = live_application(
        configuration, pinterest_handler([httpx.Response(201, json={"id": "556"})])
    )
    pin = app.launch_workflow.prepare_launch_handoff(NOW)["result"].pin_drafts[0]
    approve(app, pin.pin_id)
    app.publication_service.publish_due_selected_pin(pin.pin_id, NOW)
    values = json.loads(configuration.catalog_path.read_text())
    values["products"][0]["title"] = "Oak Coffee Table, Large"
    configuration.catalog_path.write_text(json.dumps(values))
    result = app.product_change_service.reconcile_product_event(
        {"type": "product.updated", "product_ids": [pin.product_id]}, NOW
    )
    [action] = app.publication_repository.list_live_pin_actions(pin.tenant_id)
    assert result["queued_live_actions"] == [action["action_id"]]
    assert action["action"] == "update"
    assert action["payload"]["title"] == "Oak Coffee Table, Large"
    assert "link" not in action["payload"]
