from datetime import UTC, datetime, timedelta

import httpx
import pytest

from email_agent_premium.connectors import HTTPSnapshotSource
from email_agent_premium.connectors.http import SourceError
from email_agent_premium.domain import Event, Snapshot

NOW = datetime(2026, 1, 15, tzinfo=UTC)


def source(monkeypatch, payload, **options):
    monkeypatch.setenv("CLIENT_FEED_KEY", "secret-key")

    def handler(request):
        assert request.method == "GET"
        assert str(request.url) == "https://client.test/private/snapshot/"
        assert request.headers["authorization"] == "Bearer secret-key"
        return httpx.Response(200, content=payload)

    return HTTPSnapshotSource(
        {"url": "https://client.test/private/snapshot/", "token_env": "CLIENT_FEED_KEY", **options},
        httpx.Client(transport=httpx.MockTransport(handler)),
    )


def test_authenticated_feed_preserves_original_freshness_and_filters(monkeypatch):
    exported = Snapshot(
        tenant_id="tenant-a",
        collected_at=NOW,
        events=[
            Event(id="inside", kind="clicked", occurred_at=NOW - timedelta(hours=1)),
            Event(id="old", kind="opened", occurred_at=NOW - timedelta(days=30)),
        ],
    )
    result = source(monkeypatch, exported.model_dump_json()).collect(
        "tenant-a",
        NOW - timedelta(days=7),
        NOW,
    )
    assert result.collected_at == NOW
    assert result.source == "http_snapshot"
    assert [e.id for e in result.events] == ["inside"]


@pytest.mark.parametrize(
    "payload",
    [
        Snapshot(tenant_id="another-tenant", collected_at=NOW).model_dump_json(),
        Snapshot(
            tenant_id="tenant-a", collected_at=datetime.now(UTC) + timedelta(days=1)
        ).model_dump_json(),
        '{"secret": "private@example.test"}',
    ],
)
def test_feed_rejects_tenant_future_time_and_invalid_contract(monkeypatch, payload):
    with pytest.raises(SourceError) as error:
        source(monkeypatch, payload).collect("tenant-a", NOW - timedelta(days=1), NOW)
    assert "private@example.test" not in str(error.value)


def test_feed_stream_enforces_byte_limit(monkeypatch):
    with pytest.raises(SourceError, match="byte limit"):
        source(monkeypatch, b"x" * 200_000, max_bytes=1000).collect(
            "tenant-a",
            NOW - timedelta(days=1),
            NOW,
        )


def test_feed_does_not_forward_token_through_redirect(monkeypatch):
    monkeypatch.setenv("CLIENT_FEED_KEY", "secret")
    requests = []

    def handler(request):
        requests.append(request)
        return httpx.Response(302, headers={"location": "https://other.test/"})

    feed = HTTPSnapshotSource(
        {"url": "https://client.test/feed", "token_env": "CLIENT_FEED_KEY"},
        httpx.Client(transport=httpx.MockTransport(handler)),
    )
    with pytest.raises(SourceError, match="HTTP 302"):
        feed.collect("tenant-a", NOW - timedelta(days=1), NOW)
    assert len(requests) == 1


@pytest.mark.parametrize(
    "url",
    [
        "http://client.test/feed",
        "https://secret@client.test/feed",
        "https://client.test/feed?token=secret",
    ],
)
def test_feed_rejects_insecure_or_credential_bearing_urls(url):
    with pytest.raises(SourceError):
        HTTPSnapshotSource({"url": url})


def test_feed_retries_transient_error_with_bounded_budget(monkeypatch):
    monkeypatch.setenv("CLIENT_FEED_KEY", "secret")
    requests = []

    def handler(request):
        requests.append(request)
        return httpx.Response(503, text="private-token")

    feed = HTTPSnapshotSource(
        {"url": "https://client.test/feed", "token_env": "CLIENT_FEED_KEY"},
        httpx.Client(transport=httpx.MockTransport(handler)),
    )
    feed.http.sleeper = lambda _: None
    with pytest.raises(SourceError) as error:
        feed.collect("tenant-a", NOW - timedelta(days=1), NOW)
    assert len(requests) == 3
    assert "private-token" not in str(error.value)
