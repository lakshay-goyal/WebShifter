"""Read-only account reporting preserves evidence age, tenant scope and unknowns."""

from datetime import UTC, datetime

import httpx
import pytest

from pinterest_agent_premium.domain_models.marketing_evidence_models import (
    MerchantMarketingSnapshot,
    PinPerformanceEvidence,
    ProductCatalogRecord,
)
from pinterest_agent_premium.infrastructure_adapters.pinterest_api_reporting_snapshot_source import (
    PinterestApiReportingSnapshotSource,
    PinterestReportingSourceConfiguration,
)


class FixtureMerchantSource:
    def __init__(self, tenant_id="merchant-a"):
        self.snapshot = MerchantMarketingSnapshot(
            tenant_id=tenant_id,
            collected_at=datetime(2026, 11, 1, tzinfo=UTC),
            products=(),
            performance=(
                PinPerformanceEvidence(
                    record_id="old-export",
                    pin_id="old-pin",
                    product_id="old-product",
                    observed_at=datetime(2026, 11, 20, tzinfo=UTC),
                    impressions=999,
                ),
            ),
        )

    def collect_merchant_snapshot(self, tenant_id):
        return self.snapshot


def build_reporting_source(monkeypatch, handler, *, merchant=None, source_options=None):
    monkeypatch.setenv("REPORTING_TEST_TOKEN", "synthetic-not-a-real-token")
    return PinterestApiReportingSnapshotSource(
        merchant or FixtureMerchantSource(),
        PinterestReportingSourceConfiguration(
            account_id="1234",
            token_environment="REPORTING_TEST_TOKEN",
            analytics_lookback_days=2,
            **(source_options or {}),
        ),
        clock=lambda: datetime(2026, 11, 22, 12, tzinfo=UTC),
        http_client=httpx.Client(transport=httpx.MockTransport(handler)),
    )


def test_daily_buckets_replace_exports_and_preserve_merchant_age(monkeypatch):
    seen = []

    def handler(request):
        seen.append(request)
        if request.url.path.endswith("/user_account"):
            return httpx.Response(200, json={"id": "1234"})
        assert request.url.params["content_type"] == "ORGANIC"
        assert request.url.params["source"] == "YOUR_PINS"
        assert request.url.params["start_date"] == "2026-11-20"
        assert request.url.params["end_date"] == "2026-11-21"
        return httpx.Response(
            200,
            json={
                "all": {
                    "daily_metrics": [
                        {
                            "date": "2026-11-20",
                            "data_status": "READY",
                            "metrics": {"IMPRESSION": 20, "SAVE": 2, "OUTBOUND_CLICK": 3},
                        },
                        {
                            "date": "2026-11-21",
                            "data_status": "PROCESSING",
                            "metrics": {"IMPRESSION": 5},
                        },
                    ],
                    "summary_metrics": {"IMPRESSION": 25},
                }
            },
        )

    source = build_reporting_source(monkeypatch, handler)
    result = source.collect_merchant_snapshot("merchant-a")
    repeated = source.collect_merchant_snapshot("merchant-a")
    assert result.collected_at == datetime(2026, 11, 1, tzinfo=UTC)
    assert len(result.performance) == 2
    assert result.performance[0].impressions == 20
    assert result.performance[0].sessions is None
    assert result.performance[1].impressions is None
    assert result.performance == repeated.performance
    assert all(request.url.host == "api.pinterest.com" for request in seen)
    assert all(request.method == "GET" for request in seen)


def test_token_account_mismatch_stops_before_reporting(monkeypatch):
    calls = []

    def handler(request):
        calls.append(request)
        return httpx.Response(200, json={"id": "wrong-account"})

    source = build_reporting_source(monkeypatch, handler)
    with pytest.raises(ValueError, match="another account"):
        source.collect_merchant_snapshot("merchant-a")
    assert len(calls) == 1


def test_cross_tenant_source_rejected_before_network(monkeypatch):
    def handler(request):
        pytest.fail("Cross-tenant evidence must not reach Pinterest")

    source = build_reporting_source(monkeypatch, handler, merchant=FixtureMerchantSource("other"))
    with pytest.raises(ValueError, match="another tenant"):
        source.collect_merchant_snapshot("merchant-a")


@pytest.mark.parametrize("status", [302, 401, 403, 429, 500])
def test_non_success_never_exposes_provider_body_or_follows_redirect(monkeypatch, status):
    def handler(request):
        return httpx.Response(
            status,
            text="private-response-must-not-be-logged",
            headers={"Location": "https://other.example/"},
        )

    source = build_reporting_source(monkeypatch, handler)
    with pytest.raises(ValueError) as failure:
        source.collect_merchant_snapshot("merchant-a")
    assert "private-response" not in str(failure.value)
    assert str(status) in str(failure.value)


def test_duplicate_daily_buckets_are_rejected(monkeypatch):
    def handler(request):
        if request.url.path.endswith("/user_account"):
            return httpx.Response(200, json={"id": "1234"})
        daily = {"date": "2026-11-20", "data_status": "READY", "metrics": {}}
        return httpx.Response(200, json={"all": {"daily_metrics": [daily, daily]}})

    source = build_reporting_source(monkeypatch, handler)
    with pytest.raises(ValueError, match="Overlapping"):
        source.collect_merchant_snapshot("merchant-a")


def test_missing_days_remain_unknown(monkeypatch):
    def handler(request):
        if request.url.path.endswith("/user_account"):
            return httpx.Response(200, json={"id": "1234"})
        return httpx.Response(200, json={"all": {"daily_metrics": []}})

    source = build_reporting_source(monkeypatch, handler)
    result = source.collect_merchant_snapshot("merchant-a")
    assert len(result.performance) == 2
    assert all(row.impressions is None for row in result.performance)


def test_trends_require_explicit_merchant_category_mapping(monkeypatch):
    merchant = FixtureMerchantSource()
    merchant.snapshot = merchant.snapshot.model_copy(
        update={
            "products": (
                ProductCatalogRecord(
                    product_id="table-1",
                    title="Oak table",
                    category="Living room",
                    product_url="https://merchant.example/products/table",
                    image_url="https://merchant.example/table.jpg",
                    price="10.00",
                    currency="USD",
                    stock_quantity=2,
                ),
            )
        }
    )

    def handler(request):
        if request.url.path.endswith("/user_account"):
            return httpx.Response(200, json={"id": "1234"})
        if "/trends/" in request.url.path:
            assert request.url.path == "/v5/trends/keywords/US/top/growing"
            return httpx.Response(
                200,
                json={
                    "trends": [
                        {"keyword": "room ideas", "pct_growth_mom": 400},
                        {"keyword": "unrelated trend", "pct_growth_mom": 900},
                        {"keyword": "wrong category", "pct_growth_mom": 300},
                    ]
                },
            )
        return httpx.Response(200, json={"all": {"daily_metrics": []}})

    source = build_reporting_source(
        monkeypatch,
        handler,
        merchant=merchant,
        source_options={
            "trends_region": "US",
            "keyword_categories": {
                "room ideas": "Living room",
                "wrong category": "Missing category",
            },
        },
    )
    result = source.collect_merchant_snapshot("merchant-a")
    assert [item.keyword for item in result.keywords] == ["room ideas"]
    assert result.keywords[0].relative_interest is None
    assert "retrieved_at:" in result.keywords[0].source


def test_reporting_network_failure_is_sanitized(monkeypatch):
    def handler(request):
        raise httpx.ReadTimeout("provider-body-and-token-should-stay-private", request=request)

    source = build_reporting_source(monkeypatch, handler)
    with pytest.raises(ValueError, match="request failed") as failure:
        source.collect_merchant_snapshot("merchant-a")
    assert "private" not in str(failure.value)
