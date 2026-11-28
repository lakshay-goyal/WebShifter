import io
import json
import sqlite3
from datetime import UTC, datetime, timedelta
from pathlib import Path

import httpx
import pytest
from conftest import NOW
from fastapi.testclient import TestClient
from PIL import Image
from test_publication_lifecycle_and_retries import (
    approve,
    live_application,
    live_configuration,
    pinterest_handler,
)

from pinterest_agent.application_factories.pinterest_launch_application_factory import (
    PinterestLaunchApplicationFactory,
)
from pinterest_agent.domain_models.merchant_catalog_models import MerchantProfile
from pinterest_agent.entrypoints.pinterest_due_pin_scheduler_loop import (
    run_scheduler_cycle_for_all_tenants,
)
from pinterest_agent.feature_services.catalog_quality_validation_service import (
    CatalogQualityValidationService,
)
from pinterest_agent.feature_services.pin_copy_template_catalog import PinCopyTemplateCatalog
from pinterest_agent.http_service.pinterest_agent_http_application import (
    PinterestAgentHttpApplicationFactory,
)
from pinterest_agent.http_service.tenant_connection_configuration import (
    PinterestServiceConfiguration,
)
from pinterest_agent.infrastructure_adapters.authenticated_boilerplate_snapshot_source import (
    AuthenticatedBoilerplateSnapshotReader,
)
from pinterest_agent.infrastructure_adapters.openrouter_product_creative_selector import (
    BudgetedProductCreativeSelector,
    OfflineProductCreativeSelector,
)
from pinterest_agent.infrastructure_adapters.pillow_pin_creative_renderer import (
    PillowPinCreativeRenderer,
)
from pinterest_agent.infrastructure_adapters.pinterest_oauth_token_provider import (
    PinterestOAuthTokenProvider,
    SqlitePinterestTokenStore,
)

ENCRYPTION_KEY = "k" * 48


# 3. OAuth -------------------------------------------------------------------------------


@pytest.fixture
def oauth_environment(monkeypatch):
    monkeypatch.setenv("TEST_APP_ID", "1234")
    monkeypatch.setenv("TEST_APP_SECRET", "synthetic-secret")
    monkeypatch.setenv("TEST_TOKEN_KEY", ENCRYPTION_KEY)
    monkeypatch.delenv("TEST_STATIC_TOKEN", raising=False)


def provider(tmp_path, handler, clock, tenant="merchant-one"):
    return PinterestOAuthTokenProvider(
        tenant,
        SqlitePinterestTokenStore(tmp_path / "oauth.sqlite3"),
        "TEST_APP_ID",
        "TEST_APP_SECRET",
        "TEST_TOKEN_KEY",
        "TEST_STATIC_TOKEN",
        httpx.Client(transport=httpx.MockTransport(handler)),
        clock,
    )


def test_tokens_are_encrypted_per_tenant_and_refreshed_before_expiry(tmp_path, oauth_environment):
    requests = []

    def handler(request):
        requests.append(request)
        return httpx.Response(
            200,
            json={
                "access_token": "pina_new_access",
                "refresh_token": "pinr_rotated",
                "expires_in": 2592000,
                "refresh_token_expires_in": 31536000,
                "scope": "pins:write boards:read",
            },
        )

    clock = {"now": NOW}
    tokens = provider(tmp_path, handler, lambda: clock["now"])
    tokens.install_tokens("pina_first_access", "pinr_first", 3600, 31536000, "pins:write")
    raw = (tmp_path / "oauth.sqlite3").read_bytes()
    assert b"pina_first_access" not in raw and b"pinr_first" not in raw
    assert tokens.read_access_token() == "pina_first_access"
    assert not requests
    clock["now"] = NOW + timedelta(minutes=55)  # Within the 10-minute refresh margin.
    assert tokens.read_access_token() == "pina_new_access"
    body = requests[0].content.decode()
    assert "grant_type=refresh_token" in body and "refresh_token=pinr_first" in body
    assert requests[0].headers["authorization"].startswith("Basic ")
    assert str(requests[0].url) == "https://api.pinterest.com/v5/oauth/token"
    health = tokens.read_token_health()
    assert health["status"] == "healthy" and health["last_refresh_status"] == "refreshed"
    assert "pina" not in json.dumps(health)
    other_tenant = provider(tmp_path, handler, lambda: clock["now"], tenant="merchant-two")
    with sqlite3.connect(tmp_path / "oauth.sqlite3") as connection:
        connection.execute("UPDATE oauth_tokens SET tenant_id='merchant-two'")
    with pytest.raises(ValueError, match="decrypted"):
        other_tenant.read_access_token()


def test_forced_refresh_failure_is_reported_in_health(tmp_path, oauth_environment):
    tokens = provider(tmp_path, lambda request: httpx.Response(400), lambda: NOW)
    tokens.install_tokens("pina_access", "pinr_refresh", 3600, 86400 * 3)
    assert tokens.read_token_health()["status"] == "expiring_soon"
    assert tokens.read_access_token(force_refresh=True) == "pina_access"
    assert tokens.read_token_health()["status"] == "refresh_failed"


def test_static_token_remains_fallback(tmp_path, oauth_environment, monkeypatch):
    tokens = provider(tmp_path, lambda request: httpx.Response(500), lambda: NOW)
    assert tokens.read_token_health()["status"] == "missing"
    monkeypatch.setenv("TEST_STATIC_TOKEN", "static-token")
    assert tokens.read_access_token() == "static-token"
    assert tokens.read_token_health()["status"] == "static_token"


def test_authorization_code_exchange_installs_tokens(tmp_path, oauth_environment):
    def handler(request):
        assert "grant_type=authorization_code" in request.content.decode()
        return httpx.Response(200, json={"access_token": "pina_a", "expires_in": 100})

    tokens = provider(tmp_path, handler, lambda: NOW)
    health = tokens.exchange_authorization_code("code_12345678", "https://shop.example/cb")
    assert health["source"] == "oauth"
    with pytest.raises(ValueError):
        tokens.exchange_authorization_code("x", "http://insecure")


# Creative and copy ----------------------------------------------------------------------


def synthetic_photo(size=(1200, 1600), colour=(120, 90, 60)) -> bytes:
    output = io.BytesIO()
    Image.new("RGB", size, colour).save(output, format="JPEG")
    return output.getvalue()


class FakeImageFetcher:
    def __init__(self):
        self.calls = []

    def fetch_product_image(self, url, allowed_hosts):
        assert "images.example.com" in allowed_hosts
        self.calls.append(url)
        return synthetic_photo()


def test_renderer_outputs_deterministic_2_by_3_jpeg(tmp_path, configuration):
    renderer = PillowPinCreativeRenderer(tmp_path, FakeImageFetcher())
    merchant = configuration.merchant
    from pinterest_agent.domain_models.merchant_catalog_models import ProductRecord

    product = ProductRecord.model_validate(
        json.loads(configuration.catalog_path.read_text())["products"][0]
    )
    first = renderer.compose_creative(synthetic_photo(), merchant, product, "pad_title")
    assert first == renderer.compose_creative(synthetic_photo(), merchant, product, "pad_title")
    for variant in ("pad", "pad_title", "crop"):
        rendered = renderer.render_product_creative(
            merchant, product, variant, {"images.example.com"}
        )
        with Image.open(tmp_path / merchant.tenant_id / rendered.relative_path) as image:
            assert image.size == (1000, 1500)
    with pytest.raises(ValueError, match="decoded"):
        renderer.compose_creative(b"not an image", merchant, product, "pad")


def test_prepare_renders_up_to_three_variants_and_publishes_creative(configuration):
    fetcher = FakeImageFetcher()
    config = configuration.model_copy(
        update={"creative_renderer": "pillow", "creative_variants": ["pad", "pad_title", "crop"]}
    )
    app = PinterestLaunchApplicationFactory(config, image_fetcher=fetcher).build_application()
    drafts = app.launch_workflow.prepare_launch_handoff(NOW)["result"].pin_drafts
    assert [draft.creative_variant for draft in drafts] == ["pad", "pad_title", "crop"]
    assert len({draft.pin_id for draft in drafts}) == 3 and len(fetcher.calls) == 1
    assert all((draft.image_width, draft.image_height) == (1000, 1500) for draft in drafts)
    for draft in drafts:  # Distinct creatives do not collide on the media reservation.
        approve(app, draft.pin_id)
    assert app.publication_service.publish_due_selected_pin(drafts[0].pin_id, NOW).status == (
        "dry_run"
    )
    creative = config.output_directory / config.merchant.tenant_id / drafts[1].creative_path
    creative.write_bytes(b"tampered")
    outcome = app.publication_service.publish_due_selected_pin(drafts[1].pin_id, NOW)
    assert outcome.status == "rejected" and "changed" in outcome.message


def test_per_run_cap_counts_every_variant(configuration):
    config = configuration.model_copy(
        update={
            "creative_renderer": "pillow",
            "creative_variants": ["pad", "crop"],
            "max_pin_drafts": 1,
        }
    )
    app = PinterestLaunchApplicationFactory(
        config, image_fetcher=FakeImageFetcher()
    ).build_application()
    assert len(app.launch_workflow.prepare_launch_handoff(NOW)["result"].pin_drafts) == 1


def test_unavailable_image_falls_back_to_source_photo_with_warning(configuration):
    class FailingFetcher:
        def fetch_product_image(self, url, hosts):
            raise ValueError("Product image unavailable (HTTP 404)")

    config = configuration.model_copy(update={"creative_renderer": "pillow"})
    app = PinterestLaunchApplicationFactory(
        config, image_fetcher=FailingFetcher()
    ).build_application()
    result = app.launch_workflow.prepare_launch_handoff(NOW)["result"]
    assert [draft.creative_variant for draft in result.pin_drafts] == ["source"]
    assert any(item.code == "creative_unavailable" for item in result.findings)


def test_locale_templates_are_used_for_copy_and_validation(configuration):
    config = configuration.model_copy(update={"copy_locale": "es"})
    app = PinterestLaunchApplicationFactory(config).build_application()
    draft = app.launch_workflow.prepare_launch_handoff(NOW)["result"].pin_drafts[0]
    assert draft.description.startswith("Descubre este producto")
    assert draft.copy_locale == "es"
    approve(app, draft.pin_id)
    assert app.publication_service.publish_due_selected_pin(draft.pin_id, NOW).status == "dry_run"
    with pytest.raises(ValueError, match="locale"):
        PinCopyTemplateCatalog.require_supported_locale("xx")


def test_english_source_pin_identity_is_unchanged(prepared_pin):
    assert prepared_pin.description == (
        "Explore this product: Oak Coffee Table. Material: solid oak. Finish: natural. "
        "Theme: small living room ideas. View current product details at Example Home."
    )
    assert prepared_pin.alt_text == "Merchant-provided photograph of Oak Coffee Table."


# Fixes ----------------------------------------------------------------------------------


def test_shopify_cdn_is_allow_listed_for_shopify_tenants():
    merchant = MerchantProfile(
        tenant_id="demo",
        brand_name="Brand",
        storefront_url="https://example.com",
        store_platform="shopify",
        market="US",
    )
    assert "cdn.shopify.com" in CatalogQualityValidationService.approved_image_hosts(merchant)
    woo = merchant.model_copy(update={"store_platform": "woocommerce"})
    assert "cdn.shopify.com" not in CatalogQualityValidationService.approved_image_hosts(woo)


def test_budgeted_selector_falls_back_when_model_fails_or_budget_spent(application):
    state = application.launch_workflow.prepare_launch_handoff(NOW)
    product = state["catalog"].products[0]

    class BrokenModel:
        def select_product_creative(self, product, opportunities):
            raise TimeoutError("synthetic model timeout")

    selector = BudgetedProductCreativeSelector(BrokenModel(), OfflineProductCreativeSelector(), 30)
    assert selector.select_product_creative(product, state["opportunities"]).product_id
    ticks = iter([0, 100, 100])
    spent = BudgetedProductCreativeSelector(
        BrokenModel(), OfflineProductCreativeSelector(), 30, clock=lambda: next(ticks)
    )
    spent.select_product_creative(product, state["opportunities"])
    assert spent.fallback_selections == 1


def test_snapshot_reader_fetches_once_per_window(monkeypatch):
    monkeypatch.setenv("TEST_FEED", "f" * 40)
    calls = []

    def handler(request):
        calls.append(1)
        return httpx.Response(200, json={"tenant_id": "merchant"})

    reader = AuthenticatedBoilerplateSnapshotReader(
        {"snapshot_url": "https://store.example/feed", "feed_token_environment": "TEST_FEED"},
        httpx.Client(transport=httpx.MockTransport(handler)),
    )
    for _ in range(3):
        reader.read_snapshot("merchant")
    assert len(calls) == 1


# HTTP service: scheduler, events, analytics, reports, health ----------------------------


@pytest.fixture
def service(tmp_path, monkeypatch):
    root = Path(__file__).parents[1]
    now = datetime.now(UTC)
    config = json.loads((root / "examples/merchant-config.json").read_text())
    config["merchant"]["tenant_id"] = "merchant-one"
    catalog = json.loads((root / "examples/merchant-catalog.json").read_text())
    catalog.update(tenant_id="merchant-one", collected_at=now.isoformat())
    (tmp_path / "catalog.json").write_text(json.dumps(catalog))
    research = json.loads((root / "examples/keyword-research.json").read_text())
    for item in research:
        item["observed_at"] = (now - timedelta(days=1)).isoformat()
    (tmp_path / "research.json").write_text(json.dumps(research))
    config.update(
        catalog_path=str(tmp_path / "catalog.json"),
        research_path=str(tmp_path / "research.json"),
        output_directory=str(tmp_path / "handoff"),
        publishing_database_path=str(tmp_path / "publish.sqlite3"),
    )
    (tmp_path / "config.json").write_text(json.dumps(config))
    monkeypatch.setenv("SVC_VIEWER", "viewer-" + "v" * 40)
    monkeypatch.setenv("SVC_OPERATOR", "operator-" + "o" * 40)
    monkeypatch.setenv("PINTEREST_TOKEN_ENCRYPTION_KEY", ENCRYPTION_KEY)
    bindings = PinterestServiceConfiguration.model_validate(
        {
            "tenants": [
                {
                    "tenant_id": "merchant-one",
                    "configuration_path": str(tmp_path / "config.json"),
                    "state_directory": str(tmp_path / "state"),
                    "viewer_token_environment": "SVC_VIEWER",
                    "operator_token_environment": "SVC_OPERATOR",
                }
            ]
        }
    )
    client = TestClient(PinterestAgentHttpApplicationFactory(bindings).create_http_application())
    viewer = {"Authorization": "Bearer viewer-" + "v" * 40}
    operator = {"Authorization": "Bearer operator-" + "o" * 40}

    def command(name, payload, key):
        response = client.post(
            f"/v1/tenants/merchant-one/commands/{name}",
            json={"actor": "verified-owner", **payload},
            headers={**operator, "Idempotency-Key": key},
        )
        assert response.status_code == 200, response.text
        return response.json()

    return {
        "client": client,
        "viewer": viewer,
        "operator": operator,
        "command": command,
        "bindings": bindings,
        "tmp": tmp_path,
    }


def test_launch_report_is_viewable_after_prepare(service):
    client, command = service["client"], service["command"]
    prepared = command("prepare", {}, "prepare_key_00000001")
    report_id = prepared["result"]["report_id"]
    dashboard = client.get("/v1/tenants/merchant-one/dashboard", headers=service["viewer"]).json()
    assert dashboard["reports"][0]["id"] == report_id
    report = client.get(f"/v1/tenants/merchant-one/reports/{report_id}", headers=service["viewer"])
    assert report.status_code == 200 and report.json()["tenant_id"] == "merchant-one"
    assert dashboard["summary"]["drafts"] == 1
    assert dashboard["token_health"]["status"] in ("missing", "static_token")


def test_scheduler_publishes_only_after_operator_enables_it(service):
    client, command = service["client"], service["command"]
    command("prepare", {}, "prepare_key_00000002")
    dashboard = client.get("/v1/tenants/merchant-one/dashboard", headers=service["viewer"]).json()
    pin_id = dashboard["drafts"][0]["pin_id"]
    start = datetime.now(UTC) - timedelta(seconds=1)
    command(
        "approve-pin",
        {
            "identifier": pin_id,
            "publish_at": start.isoformat(),
            "expires_at": (start + timedelta(days=1)).isoformat(),
        },
        "approve_key_00000002",
    )
    run = client.post("/v1/tenants/merchant-one/scheduler/run", headers=service["operator"])
    assert run.status_code == 200
    assert run.json()["publications"] == {"status": "scheduling_not_enabled"}
    assert (
        client.post("/v1/tenants/merchant-one/scheduler/run", headers=service["viewer"]).status_code
        == 403
    )
    command("enable-scheduler", {}, "scheduler_key_000001")
    results = run_scheduler_cycle_for_all_tenants(service["bindings"])
    assert results[0]["publications"]["publications"] == [{"pin_id": pin_id, "status": "dry_run"}]
    again = client.post(
        "/v1/tenants/merchant-one/scheduler/run", headers=service["operator"]
    ).json()
    assert again["publications"]["publications"] == []  # Idempotent: nothing left to submit.
    dashboard = client.get("/v1/tenants/merchant-one/dashboard", headers=service["viewer"]).json()
    assert dashboard["summary"]["dry_run"] == 1 and dashboard["scheduler"]["enabled"]
    assert dashboard["scheduler"]["last_heartbeat_at"]
    health = client.get("/health").json()
    assert health["tenants"][0]["database"] == "writable"
    assert health["tenants"][0]["scheduler_status"] == "ok"
    assert "merchant-one" not in json.dumps(health)
    events = client.get("/v1/tenants/merchant-one/events", headers=service["viewer"]).json()
    assert [event["event_type"] for event in events["events"]] == ["pin_dry_run"]


def test_product_event_endpoint_is_authenticated_idempotent_and_stales_drafts(service):
    client, command = service["client"], service["command"]
    command("prepare", {}, "prepare_key_00000003")
    catalog_path = service["tmp"] / "catalog.json"
    values = json.loads(catalog_path.read_text())
    values["products"][0]["price"] = "199.00"
    catalog_path.write_text(json.dumps(values))
    event = {
        "event_id": "shopify-webhook-0001",
        "type": "product.price_changed",
        "product_ids": ["coffee-table-01"],
        "source": "test",
    }
    url = "/v1/tenants/merchant-one/events/product"
    assert client.post(url, json=event, headers=service["viewer"]).status_code == 403
    first = client.post(url, json=event, headers=service["operator"])
    assert first.status_code == 202 and first.json()["accepted"]
    second = client.post(url, json=event, headers=service["operator"]).json()
    assert second["duplicate"]
    conflicting = {**event, "product_ids": ["lamp-02"]}
    assert client.post(url, json=conflicting, headers=service["operator"]).status_code == 409
    bad = {**event, "event_id": "x", "type": "order.created"}
    assert client.post(url, json=bad, headers=service["operator"]).status_code == 409
    dashboard = client.get("/v1/tenants/merchant-one/dashboard", headers=service["viewer"]).json()
    assert dashboard["summary"]["stale"] == 1
    assert dashboard["product_events"][0]["state"] == "processed"


def test_oauth_endpoint_is_write_only(service, monkeypatch):
    client = service["client"]
    response = client.post(
        "/v1/tenants/merchant-one/oauth",
        json={"grant": "tokens", "access_token": "pina_secret_value", "expires_in": 3600},
        headers=service["operator"],
    )
    assert response.status_code == 200 and "pina_secret_value" not in response.text
    health = client.get("/v1/tenants/merchant-one/token-health", headers=service["viewer"]).json()
    assert health["source"] == "oauth"
    assert (
        client.post(
            "/v1/tenants/merchant-one/oauth",
            json={"grant": "tokens", "access_token": "x"},
            headers=service["viewer"],
        ).status_code
        == 403
    )


# 6. Analytics ---------------------------------------------------------------------------


def test_nightly_analytics_are_stored_and_feed_baseline(configuration):
    def handler(request):
        if request.url.path.endswith("/analytics"):
            assert "IMPRESSION" in request.url.params["metric_types"]
            return httpx.Response(
                200,
                json={
                    "all": {
                        "daily_metrics": [
                            {
                                "date": "2026-11-20",
                                "data_status": "READY",
                                "metrics": {"IMPRESSION": 120, "SAVE": 4, "OUTBOUND_CLICK": 9},
                            },
                            {
                                "date": "2026-11-21",
                                "data_status": "READY",
                                "metrics": {"IMPRESSION": 80, "SAVE": 1, "OUTBOUND_CLICK": 2},
                            },
                        ]
                    }
                },
            )
        return pinterest_handler([httpx.Response(201, json={"id": "777"})])(request)

    app = live_application(configuration, handler)
    pin = app.launch_workflow.prepare_launch_handoff(NOW)["result"].pin_drafts[0]
    approve(app, pin.pin_id)
    app.publication_service.publish_due_selected_pin(pin.pin_id, NOW)
    assert app.scheduler_service.analytics_due(None, NOW)
    result = app.analytics_service.collect_published_pin_analytics(NOW)
    assert result == {"status": "complete", "pins_pulled": 1, "failed": []}
    summary = app.analytics_repository.read_analytics_summary(pin.tenant_id)
    assert (summary["impressions"], summary["saves"], summary["outbound_clicks"]) == (200, 5, 11)
    baseline = app.launch_workflow.prepare_launch_handoff(NOW)["result"].baseline
    assert baseline["impressions"] == 200 and baseline["attributed_revenue"] is None
    events = app.analytics_repository.read_events(pin.tenant_id)["events"]
    types = [event["event_type"] for event in events]
    assert types.count("pin_impression") == 2 and "pin_published" in types
    # Re-pulling identical numbers does not duplicate events; changed values get a new seq.
    app.analytics_service.collect_published_pin_analytics(NOW)
    assert len(app.analytics_repository.read_events(pin.tenant_id)["events"]) == len(events)


def test_dry_run_mode_skips_analytics(application):
    assert application.analytics_service.collect_published_pin_analytics(NOW)["status"] == "skipped"
    assert not application.scheduler_service.analytics_due(None, NOW)


def test_live_configuration_helper_is_valid(configuration):
    assert live_configuration(configuration).publication_mode == "live"


def test_health_fails_with_503_when_storage_is_not_writable(service, monkeypatch):
    from pinterest_agent.http_service.idempotent_operation_repository import (
        PinterestHttpOperationRepository,
    )

    def unwritable(self):
        raise sqlite3.OperationalError("attempt to write a readonly database")

    monkeypatch.setattr(PinterestHttpOperationRepository, "check_writable", unwritable)
    response = service["client"].get("/health")
    assert response.status_code == 503 and response.json()["status"] == "failing"
    assert "readonly" not in response.text


def test_scheduler_cli_runs_one_cycle(service, tmp_path, capsys):
    import logging

    from pinterest_agent.entrypoints.pinterest_due_pin_scheduler_loop import main

    root = logging.getLogger()
    handlers, level = root.handlers[:], root.level
    connections = tmp_path / "connections.json"
    connections.write_text(service["bindings"].model_dump_json())
    try:
        assert main(["--connections", str(connections), "--once"]) == 0
        assert '"event": "scheduler_cycle"' in capsys.readouterr().out
    finally:
        root.handlers[:], root.level = handlers, level


def test_creative_rendering_is_time_bounded(tmp_path, configuration):
    from pinterest_agent.domain_models.merchant_catalog_models import ProductRecord

    ticks = iter([0, 0, 31])
    renderer = PillowPinCreativeRenderer(
        tmp_path, FakeImageFetcher(), time_budget_seconds=30, clock=lambda: next(ticks)
    )
    product = ProductRecord.model_validate(
        json.loads(configuration.catalog_path.read_text())["products"][0]
    )
    hosts = {"images.example.com"}
    renderer.render_product_creative(configuration.merchant, product, "pad", hosts)
    with pytest.raises(ValueError, match="time budget"):
        renderer.render_product_creative(configuration.merchant, product, "crop", hosts)
