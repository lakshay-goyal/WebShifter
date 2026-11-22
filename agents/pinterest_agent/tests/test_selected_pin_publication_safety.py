import json
import sqlite3
from datetime import timedelta

import httpx
import pytest
from conftest import NOW

from pinterest_agent.application_factories.pinterest_launch_application_factory import (
    PinterestLaunchApplicationFactory,
)
from pinterest_agent.infrastructure_adapters.pinterest_api_v5_pin_publisher import (
    PinterestApiV5PinPublisher,
)


def approve(application, pin_id):
    return application.publication_service.approve_individually_selected_pin(
        pin_id, "merchant", NOW, NOW + timedelta(days=1), NOW
    )


def test_unapproved_pin_cannot_publish(application, prepared_pin):
    with pytest.raises(ValueError, match="state: draft"):
        application.publication_service.publish_due_selected_pin(prepared_pin.pin_id, NOW)


def test_exact_selected_pin_dry_run_is_terminal(application, prepared_pin):
    approve(application, prepared_pin.pin_id)
    assert (
        application.publication_service.publish_due_selected_pin(prepared_pin.pin_id, NOW).status
        == "dry_run"
    )
    with pytest.raises(ValueError, match="state: dry_run"):
        application.publication_service.publish_due_selected_pin(prepared_pin.pin_id, NOW)


def test_approval_is_immutable(application, prepared_pin):
    approve(application, prepared_pin.pin_id)
    with pytest.raises(ValueError):
        approve(application, prepared_pin.pin_id)


def test_cross_tenant_read_cannot_discover_pin(application, prepared_pin):
    with pytest.raises(ValueError, match="Unknown Pin"):
        application.publication_repository.get_pin_draft("another-tenant", prepared_pin.pin_id)


def test_source_stock_change_after_approval_blocks_publication(
    application, prepared_pin, configuration
):
    approve(application, prepared_pin.pin_id)
    values = json.loads(configuration.catalog_path.read_text())
    values["products"][0]["in_stock"] = False
    configuration.catalog_path.write_text(json.dumps(values))
    outcome = application.publication_service.publish_due_selected_pin(prepared_pin.pin_id, NOW)
    assert outcome.status == "rejected"
    assert "invalidate" in outcome.message


def test_approved_content_tampering_blocks_submission(application, prepared_pin, configuration):
    approve(application, prepared_pin.pin_id)
    changed = prepared_pin.model_copy(update={"title": "Tampered title"})
    with sqlite3.connect(configuration.publishing_database_path) as connection:
        connection.execute(
            "UPDATE pin_publications SET draft_json=? WHERE tenant_id=? AND pin_id=?",
            (changed.model_dump_json(), changed.tenant_id, changed.pin_id),
        )
    outcome = application.publication_service.publish_due_selected_pin(prepared_pin.pin_id, NOW)
    assert outcome.status == "rejected"
    assert "content changed" in outcome.message


@pytest.mark.parametrize(
    "changed_fields",
    [
        {"image_url": "https://images.example.com/wrong-product.jpg"},
        {"destination_url": "https://example.com/wrong-product"},
        {"description": "Unverified 90 percent discount"},
    ],
)
def test_even_selected_imported_draft_must_match_product_evidence(
    application, prepared_pin, changed_fields
):
    imported = prepared_pin.model_copy(update={"pin_id": "b" * 24, **changed_fields})
    application.publication_repository.save_pin_drafts([imported])
    approve(application, imported.pin_id)
    result = application.publication_service.publish_due_selected_pin(imported.pin_id, NOW)
    assert result.status == "rejected"
    assert "evidence" in result.message or "unverified" in result.message


def test_relaxed_publication_policy_invalidates_approval(application, prepared_pin, configuration):
    approve(application, prepared_pin.pin_id)
    changed = configuration.model_copy(update={"max_catalog_age_hours": 168})
    app = PinterestLaunchApplicationFactory(changed).build_application()
    outcome = app.publication_service.publish_due_selected_pin(prepared_pin.pin_id, NOW)
    assert outcome.status == "rejected"
    assert "policy changed" in outcome.message


def test_same_media_reselection_with_new_id_is_blocked(application, prepared_pin):
    approve(application, prepared_pin.pin_id)
    duplicate = prepared_pin.model_copy(
        update={
            "pin_id": "a" * 24,
            "creative_format": "educational",
            "destination_url": prepared_pin.destination_url + "&utm_term=changed",
        }
    )
    application.publication_repository.save_pin_drafts([duplicate])
    with pytest.raises(ValueError, match="already selected"):
        approve(application, duplicate.pin_id)


def test_parallel_claim_is_not_submitted_twice(application, prepared_pin):
    approve(application, prepared_pin.pin_id)
    application.publication_repository.claim_selected_pin(
        prepared_pin.tenant_id, prepared_pin.pin_id, NOW
    )
    with pytest.raises(ValueError, match="running"):
        application.publication_service.publish_due_selected_pin(prepared_pin.pin_id, NOW)
    with pytest.raises(ValueError, match="uncertain"):
        application.publication_service.publish_due_selected_pin(
            prepared_pin.pin_id, NOW + timedelta(minutes=11)
        )
    assert (
        application.publication_repository.read_publication_status(
            prepared_pin.tenant_id, prepared_pin.pin_id
        )["state"]
        == "uncertain"
    )


def test_expired_approval_cannot_publish(application, prepared_pin):
    approve(application, prepared_pin.pin_id)
    with pytest.raises(ValueError, match="expired"):
        application.publication_service.publish_due_selected_pin(
            prepared_pin.pin_id, NOW + timedelta(days=2)
        )


@pytest.mark.parametrize(
    "post_behavior,expected",
    [
        ("timeout", "uncertain"),
        ("bad_receipt", "uncertain"),
        ("server_error", "uncertain"),
        ("rate_limit", "rate_limited"),
        ("accepted", "published"),
    ],
)
def test_live_transport_ambiguous_outcomes_never_retry(
    application, prepared_pin, monkeypatch, post_behavior, expected
):
    calls = []
    monkeypatch.setenv("TEST_PINTEREST_TOKEN", "synthetic-test-token")
    merchant = application.launch_workflow.configuration.merchant.model_copy(
        update={"pinterest_account_username": "merchant"}
    )

    def handler(request):
        calls.append(request.method)
        if request.url.path.endswith("/user_account"):
            return httpx.Response(200, json={"username": "merchant"})
        if "/boards/" in request.url.path:
            return httpx.Response(200, json={"owner": {"username": "merchant"}})
        if post_behavior == "timeout":
            raise httpx.ReadTimeout("synthetic", request=request)
        if post_behavior == "bad_receipt":
            return httpx.Response(201, json={})
        if post_behavior == "server_error":
            return httpx.Response(503)
        if post_behavior == "rate_limit":
            return httpx.Response(429)
        return httpx.Response(201, json={"id": "12345678"})

    publisher = PinterestApiV5PinPublisher(
        "TEST_PINTEREST_TOKEN", httpx.Client(transport=httpx.MockTransport(handler))
    )
    assert publisher.publish_selected_pin(prepared_pin, merchant).status == expected
    assert calls.count("POST") == 1
