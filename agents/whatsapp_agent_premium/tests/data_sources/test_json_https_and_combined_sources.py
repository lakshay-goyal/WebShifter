"""Regression coverage for json https and combined sources."""

import httpx
import pytest

from whatsapp_agent_premium.application.environment_credentials import EnvironmentCredentialReader
from whatsapp_agent_premium.application.settings_models import DataSourceSettings
from whatsapp_agent_premium.data_models.application_exceptions import (
    ConfigurationError,
    DataCollectionError,
)
from whatsapp_agent_premium.data_models.collected_client_data import CollectedClientData
from whatsapp_agent_premium.data_models.time_windows import TimeWindow
from whatsapp_agent_premium.data_sources.combined_client_data_sources import (
    CombinedClientDataSource,
)
from whatsapp_agent_premium.data_sources.https_feed_data_source import (
    AuthenticatedHttpsClientDataSource,
)
from whatsapp_agent_premium.data_sources.json_file_data_source import JsonFileClientDataSource
from whatsapp_agent_premium.data_sources.source_factory import ClientDataSourceFactory

WINDOW = TimeWindow(start="2026-11-01T00:00:00Z", end="2026-11-22T00:00:00Z")


def test_json_rejects_wrong_tenant(tmp_path):
    path = tmp_path / "source.json"
    path.write_text('{"tenant_id":"other","collected_at":"2026-11-01T00:00:00Z"}')
    with pytest.raises(DataCollectionError, match="tenant"):
        JsonFileClientDataSource(path).collect_client_data("store", WINDOW)


def test_json_preserves_collection_time_and_unknown_capabilities(tmp_path):
    path = tmp_path / "source.json"
    path.write_text('{"tenant_id":"store","collected_at":"2026-11-01T00:00:00Z"}')
    snapshot = JsonFileClientDataSource(path).collect_client_data("store", WINDOW)
    assert snapshot.collected_at == WINDOW.start
    assert snapshot.capabilities.get("read_receipts") is None


def test_json_cannot_refresh_missing_freshness(tmp_path):
    path = tmp_path / "source.json"
    path.write_text('{"tenant_id":"store"}')
    with pytest.raises(DataCollectionError, match="collected_at"):
        JsonFileClientDataSource(path).collect_client_data("store", WINDOW)


def test_https_pages_send_auth_and_have_no_arbitrary_next_url():
    seen = []

    def respond(request):
        seen.append(request)
        cursor = request.url.params.get("cursor")
        return httpx.Response(
            200,
            json={
                "snapshot": {
                    "tenant_id": "store",
                    "collected_at": "2026-11-21T00:00:00Z",
                    "events": [
                        {
                            "id": cursor or "first",
                            "kind": "visit",
                            "occurred_at": "2026-11-10T00:00:00Z",
                        }
                    ],
                },
                "next_cursor": "second" if not cursor else None,
            },
        )

    source = AuthenticatedHttpsClientDataSource(
        "https://feed.example/snapshot",
        "secret",
        client=httpx.Client(transport=httpx.MockTransport(respond)),
    )
    result = source.collect_client_data("store", WINDOW)
    assert len(result.events) == 2
    assert all(r.headers["Authorization"] == "Bearer secret" for r in seen)
    assert seen[0].url.params["tenant_id"] == "store"


def test_https_page_limit_refuses_partial_snapshot():
    client = httpx.Client(
        transport=httpx.MockTransport(
            lambda r: httpx.Response(
                200,
                json={
                    "snapshot": {"tenant_id": "store", "collected_at": "2026-11-21T00:00:00Z"},
                    "next_cursor": "more",
                },
            )
        )
    )
    with pytest.raises(DataCollectionError, match="page limit"):
        AuthenticatedHttpsClientDataSource(
            "https://feed.example/data", "secret", max_pages=1, client=client
        ).collect_client_data("store", WINDOW)


@pytest.mark.parametrize(
    "url",
    [
        "http://feed.example/data",
        "https://user:pass@feed.example/data",
        "https://127.0.0.1/data",
        "https://localhost/data",
    ],
)
def test_https_rejects_unsafe_config(url):
    with pytest.raises(ConfigurationError):
        AuthenticatedHttpsClientDataSource(url, "secret")


def test_composite_conflicting_ids_fail_and_revocation_wins():
    class Source:
        def __init__(self, value):
            self.value = value

        def collect_client_data(self, tenant_id, window):
            return self.value

    granted = CollectedClientData(
        tenant_id="store",
        contacts=[
            {
                "id": "c",
                "marketing_consent": "granted",
                "consent_at": "2026-11-21T10:00:00Z",
                "consent_evidence": "explicit",
            }
        ],
    )
    revoked = CollectedClientData(
        tenant_id="store",
        contacts=[
            {"id": "c", "marketing_consent": "revoked", "consent_at": "2026-11-21T10:00:00Z"}
        ],
    )
    merged = CombinedClientDataSource([Source(granted), Source(revoked)]).collect_client_data(
        "store", WINDOW
    )
    assert merged.contacts[0].marketing_consent == "revoked"
    a = CollectedClientData(
        tenant_id="store",
        products=[{"id": "p", "title": "A", "price": 10, "currency": "INR", "available": True}],
    )
    b = CollectedClientData(
        tenant_id="store",
        products=[{"id": "p", "title": "B", "price": 10, "currency": "INR", "available": True}],
    )
    with pytest.raises(DataCollectionError, match="Conflicting"):
        CombinedClientDataSource([Source(a), Source(b)]).collect_client_data("store", WINDOW)


def test_factory_unknown_source_is_explicit():
    with pytest.raises(ConfigurationError):
        ClientDataSourceFactory.create_client_data_source(
            DataSourceSettings(kind="unavailable"), EnvironmentCredentialReader()
        )


def test_https_redirect_is_not_followed():
    seen = []

    def respond(request):
        seen.append(str(request.url))
        return httpx.Response(302, headers={"Location": "https://other.example/steal"})

    client = httpx.Client(transport=httpx.MockTransport(respond))
    with pytest.raises(DataCollectionError, match="HTTP 302"):
        AuthenticatedHttpsClientDataSource(
            "https://feed.example/data", "secret", client=client
        ).collect_client_data("store", WINDOW)
    assert len(seen) == 1


def test_https_wrong_tenant_cannot_be_merged():
    client = httpx.Client(
        transport=httpx.MockTransport(
            lambda r: httpx.Response(
                200,
                json={
                    "snapshot": {"tenant_id": "another", "collected_at": "2026-11-21T00:00:00Z"},
                    "next_cursor": None,
                },
            )
        )
    )
    with pytest.raises(DataCollectionError, match="tenant"):
        AuthenticatedHttpsClientDataSource(
            "https://feed.example/data", "secret", client=client
        ).collect_client_data("store", WINDOW)
