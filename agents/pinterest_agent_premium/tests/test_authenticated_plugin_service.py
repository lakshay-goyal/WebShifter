import httpx
import pytest
from fastapi.testclient import TestClient

from pinterest_agent_premium.http_service.pinterest_agent_http_application import (
    PinterestAgentHttpApplicationFactory,
)
from pinterest_agent_premium.http_service.tenant_connection_configuration import (
    PinterestServiceConfiguration,
)
from pinterest_agent_premium.infrastructure_adapters.authenticated_boilerplate_snapshot_source import (
    AuthenticatedBoilerplateSnapshotReader,
)


@pytest.fixture
def service_configuration(tmp_path, monkeypatch):
    monkeypatch.setenv("TEST_PINTEREST_VIEWER", "v" * 40)
    monkeypatch.setenv("TEST_PINTEREST_OPERATOR", "o" * 40)
    return PinterestServiceConfiguration.model_validate(
        {
            "tenants": [
                {
                    "tenant_id": "merchant-one",
                    "configuration_path": str(tmp_path / "config.json"),
                    "state_directory": str(tmp_path / "state"),
                    "viewer_token_environment": "TEST_PINTEREST_VIEWER",
                    "operator_token_environment": "TEST_PINTEREST_OPERATOR",
                }
            ]
        }
    )


class FakeMarketingService:
    calls = []

    def __init__(self, binding, store):
        self.binding = binding
        self.store = store

    def validate_command(self, command, payload):
        if command not in {"review", "interrupt"}:
            raise ValueError("unsupported")

    def execute_command(self, command, payload):
        self.calls.append(payload)
        if command == "interrupt":
            raise RuntimeError("private provider body")
        return {"tenant_id": self.binding.tenant_id, "measurement": 7}

    def read_dashboard(self):
        return {"tenant_id": self.binding.tenant_id, "operations": self.store.command_status()}


@pytest.fixture
def client(service_configuration):
    FakeMarketingService.calls = []
    with TestClient(
        PinterestAgentHttpApplicationFactory(
            service_configuration, FakeMarketingService
        ).create_http_application()
    ) as value:
        yield value


def command_headers(key="operation_identity_0001", token="o" * 40):
    return {"Authorization": f"Bearer {token}", "Idempotency-Key": key}


def test_viewer_can_read_but_cannot_invoke_commands(client):
    assert (
        client.get(
            "/v1/tenants/merchant-one/dashboard", headers=command_headers(token="v" * 40)
        ).status_code
        == 200
    )
    assert (
        client.post(
            "/v1/tenants/merchant-one/commands/review",
            json={},
            headers=command_headers(token="v" * 40),
        ).status_code
        == 403
    )
    assert not FakeMarketingService.calls


def test_tenant_unknown_and_missing_auth_never_reach_service(client):
    assert (
        client.get("/v1/tenants/merchant-two/dashboard", headers=command_headers()).status_code
        == 404
    )
    assert client.get("/v1/tenants/merchant-one/dashboard").status_code == 403


def test_identical_http_retry_returns_saved_result_without_second_execution(client):
    url = "/v1/tenants/merchant-one/commands/review"
    first = client.post(url, json={"actor": "owner"}, headers=command_headers())
    second = client.post(url, json={"actor": "owner"}, headers=command_headers())
    assert first.status_code == second.status_code == 200
    assert first.json() == second.json()
    assert len(FakeMarketingService.calls) == 1
    assert client.post(url, json={"actor": "other"}, headers=command_headers()).status_code == 409


def test_interrupted_command_is_durably_held_and_never_replayed(client):
    url = "/v1/tenants/merchant-one/commands/interrupt"
    assert client.post(url, json={}, headers=command_headers()).status_code == 409
    assert client.post(url, json={}, headers=command_headers()).status_code == 409
    assert len(FakeMarketingService.calls) == 1
    assert (
        "private provider body"
        not in client.get("/v1/tenants/merchant-one/dashboard", headers=command_headers()).text
    )


def test_missing_key_and_oversize_payload_are_rejected(client):
    url = "/v1/tenants/merchant-one/commands/review"
    assert (
        client.post(url, json={}, headers={"Authorization": "Bearer " + "o" * 40}).status_code
        == 400
    )
    assert client.post(url, json={"x": "x" * 250001}, headers=command_headers()).status_code == 413
    assert not FakeMarketingService.calls


def test_configuration_rejects_reused_role_credentials(tmp_path, monkeypatch):
    monkeypatch.setenv("ONE_SECRET", "x" * 40)
    with pytest.raises(ValueError, match="distinct"):
        PinterestServiceConfiguration.model_validate(
            {
                "tenants": [
                    {
                        "tenant_id": "merchant",
                        "configuration_path": str(tmp_path / "x"),
                        "state_directory": str(tmp_path / "s"),
                        "viewer_token_environment": "ONE_SECRET",
                        "operator_token_environment": "ONE_SECRET",
                    }
                ]
            }
        )


def test_authenticated_snapshot_reader_checks_envelope_tenant(monkeypatch):
    monkeypatch.setenv("TEST_FEED", "f" * 40)

    def handler(request):
        assert request.headers["Authorization"] == "Bearer " + "f" * 40
        return httpx.Response(200, json={"tenant_id": "other-merchant"})

    reader = AuthenticatedBoilerplateSnapshotReader(
        {"snapshot_url": "https://store.example/api/feed", "feed_token_environment": "TEST_FEED"},
        httpx.Client(transport=httpx.MockTransport(handler)),
    )
    with pytest.raises(ValueError, match="another tenant"):
        reader.read_snapshot("merchant")


@pytest.mark.parametrize(
    "url",
    [
        "http://store.example/feed",
        "https://127.0.0.1/feed",
        "https://private.internal/feed",
        "https://user:secret@store.example/feed",
    ],
)
def test_snapshot_reader_rejects_unsafe_connection(url):
    with pytest.raises(ValueError):
        AuthenticatedBoilerplateSnapshotReader({"snapshot_url": url})
