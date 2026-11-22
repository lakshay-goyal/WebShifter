"""Fake HTTP verifies account binding, single-attempt handling and body redaction."""

from datetime import timedelta

import httpx
import pytest

from pinterest_agent_premium.domain_models.pin_publication_models import (
    RateLimitedPublicationError,
    SelectedPinApproval,
    UncertainPublicationError,
)
from pinterest_agent_premium.infrastructure_adapters.pinterest_api_v5_pin_publisher import (
    PinterestApiV5PinPublisher,
)


def approval(configuration, draft, now):
    return SelectedPinApproval(
        tenant_id="demo",
        draft=draft,
        approved_by="operator",
        approved_at=now,
        publish_at=now,
        expires_at=now + timedelta(hours=1),
        account_id="1234",
        configuration_fingerprint=configuration.calculate_publication_configuration_fingerprint(),
        mode="live",
    )


def test_live_publisher_checks_token_account_and_sends_exact_approved_content(
    configuration, draft, now, monkeypatch
):
    monkeypatch.setenv("TEST_PIN_TOKEN", "synthetic-key")
    calls = []

    def handler(request):
        calls.append(request)
        if request.method == "GET":
            return httpx.Response(200, json={"id": "1234"})
        assert request.url == "https://api.pinterest.com/v5/pins"
        assert b"Oak Coffee Table" in request.content
        return httpx.Response(201, json={"id": "98765"})

    publisher = PinterestApiV5PinPublisher(
        "TEST_PIN_TOKEN", httpx.Client(transport=httpx.MockTransport(handler))
    )
    receipt = publisher.publish_selected_pin(approval(configuration, draft, now))
    assert receipt.provider_pin_id == "98765"
    assert [item.method for item in calls] == ["GET", "POST"]


def test_wrong_account_stops_before_post(configuration, draft, now, monkeypatch):
    monkeypatch.setenv("TEST_PIN_TOKEN", "synthetic-key")
    calls = []

    def handler(request):
        calls.append(request)
        return httpx.Response(200, json={"id": "wrong"})

    publisher = PinterestApiV5PinPublisher(
        "TEST_PIN_TOKEN", httpx.Client(transport=httpx.MockTransport(handler))
    )
    with pytest.raises(ValueError, match="different approved account"):
        publisher.publish_selected_pin(approval(configuration, draft, now))
    assert len(calls) == 1


def test_dry_run_approval_never_reaches_network(configuration, draft, now):
    publisher = PinterestApiV5PinPublisher(
        "NO_TOKEN",
        httpx.Client(
            transport=httpx.MockTransport(
                lambda request: pytest.fail("No network for dry approval")
            )
        ),
    )
    with pytest.raises(ValueError, match="explicitly live"):
        publisher.publish_selected_pin(
            approval(configuration, draft, now).model_copy(update={"mode": "dry_run"})
        )


@pytest.mark.parametrize(
    "status,error",
    [
        (429, RateLimitedPublicationError),
        (500, UncertainPublicationError),
        (408, UncertainPublicationError),
        (401, ValueError),
    ],
)
def test_provider_failures_are_single_attempt_and_redact_bodies(
    configuration, draft, now, monkeypatch, status, error
):
    monkeypatch.setenv("TEST_PIN_TOKEN", "synthetic-key")
    calls = []

    def handler(request):
        if request.method == "GET":
            return httpx.Response(200, json={"id": "1234"})
        calls.append(request)
        return httpx.Response(status, text="sensitive provider body withheld")

    publisher = PinterestApiV5PinPublisher(
        "TEST_PIN_TOKEN", httpx.Client(transport=httpx.MockTransport(handler))
    )
    with pytest.raises(error) as result:
        publisher.publish_selected_pin(approval(configuration, draft, now))
    assert "sensitive" not in str(result.value)
    assert len(calls) == 1


def test_accepted_without_receipt_is_uncertain(configuration, draft, now, monkeypatch):
    monkeypatch.setenv("TEST_PIN_TOKEN", "synthetic-key")

    def handler(request):
        return (
            httpx.Response(200, json={"id": "1234"})
            if request.method == "GET"
            else httpx.Response(201, json={})
        )

    publisher = PinterestApiV5PinPublisher(
        "TEST_PIN_TOKEN", httpx.Client(transport=httpx.MockTransport(handler))
    )
    with pytest.raises(UncertainPublicationError):
        publisher.publish_selected_pin(approval(configuration, draft, now))
