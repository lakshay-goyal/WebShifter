import json
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import httpx
import pytest

from email_agent_premium.connectors import (
    CompositeSnapshotSource,
    FixtureSnapshotSource,
    JsonSnapshotSource,
    ShopifySnapshotSource,
    WooCommerceSnapshotSource,
)
from email_agent_premium.connectors.http import ReadOnlyHttpClient, SourceError
from email_agent_premium.domain import Customer, Event, Message, Product, Snapshot

NOW = datetime(2026, 1, 15, tzinfo=UTC)
SINCE = NOW - timedelta(days=14)


class MemorySource:
    def __init__(self, snapshot):
        self.snapshot = snapshot

    def collect(self, tenant_id, since, until):
        return self.snapshot


def snapshot(**kwargs):
    return Snapshot(tenant_id="tenant-a", collected_at=NOW, **kwargs)


def test_export_preserves_freshness_and_rejects_cross_tenant(tmp_path):
    path = tmp_path / "snapshot.json"
    path.write_text(
        snapshot(
            events=[
                Event(id="old", kind="opened", occurred_at=SINCE - timedelta(days=1)),
                Event(id="now", kind="clicked", occurred_at=NOW - timedelta(days=1)),
            ]
        ).model_dump_json()
    )
    result = JsonSnapshotSource(path).collect("tenant-a", SINCE, NOW)
    assert result.collected_at == NOW
    assert [e.id for e in result.events] == ["now"]
    assert result.source == "export"
    assert FixtureSnapshotSource(path).collect("tenant-a", SINCE, NOW).source == "fixture"
    with pytest.raises(SourceError, match="tenant"):
        JsonSnapshotSource(path).collect("tenant-b", SINCE, NOW)


def test_invalid_export_does_not_echo_sensitive_record(tmp_path):
    path = tmp_path / "bad.json"
    path.write_text(json.dumps({"email": "private@example.test"}))
    with pytest.raises(SourceError) as error:
        JsonSnapshotSource(path).collect("tenant-a", SINCE, NOW)
    assert "private@example.test" not in str(error.value)


def test_export_rejects_future_collection_time(tmp_path):
    path = tmp_path / "future.json"
    path.write_text(
        snapshot()
        .model_copy(
            update={
                "collected_at": datetime.now(UTC) + timedelta(days=1),
            }
        )
        .model_dump_json()
    )
    with pytest.raises(SourceError, match="future"):
        JsonSnapshotSource(path).collect("tenant-a", SINCE, NOW)


def test_composite_deduplicates_and_uses_oldest_freshness():
    event = Event(id="e", kind="clicked", occurred_at=NOW, customer_id="c")
    message = Message(id="m", customer_id="c", campaign_id="campaign", sent_at=NOW)
    first = snapshot(
        customers=[Customer(id="c", email="c@example.test", marketing_consent=None)],
        messages=[message],
        events=[event],
        coverage={"events": True},
    )
    second = snapshot(
        customers=[Customer(id="c", marketing_consent=True, consent_updated_at=NOW)], events=[event]
    )
    second.collected_at = NOW - timedelta(hours=20)
    result = CompositeSnapshotSource([MemorySource(first), MemorySource(second)]).collect(
        "tenant-a",
        SINCE,
        NOW,
    )
    assert result.customers[0].marketing_consent is True
    assert len(result.events) == 1
    assert result.collected_at == second.collected_at
    assert result.coverage["events"] is True


def test_composite_undated_denial_and_suppression_win():
    allowed = Customer(id="c", marketing_consent=True, consent_updated_at=NOW)
    denied = Customer(id="c", marketing_consent=False, suppressed=True)
    for customers in [(allowed, denied), (denied, allowed)]:
        result = CompositeSnapshotSource(
            [MemorySource(snapshot(customers=[c])) for c in customers]
        ).collect("tenant-a", SINCE, NOW)
        assert result.customers[0].marketing_consent is False
        assert result.customers[0].suppressed


def test_composite_conflicting_customer_emails_are_suppressed():
    result = CompositeSnapshotSource(
        [
            MemorySource(snapshot(customers=[Customer(id="c", email="first@example.test")])),
            MemorySource(snapshot(customers=[Customer(id="c", email="second@example.test")])),
        ]
    ).collect("tenant-a", SINCE, NOW)
    assert result.customers[0].suppressed
    assert any("identities" in w for w in result.warnings)


def test_composite_rejects_other_tenant_even_when_source_does_not():
    bad = snapshot().model_copy(update={"tenant_id": "tenant-b"})
    with pytest.raises(SourceError, match="tenant"):
        CompositeSnapshotSource([MemorySource(bad)]).collect("tenant-a", SINCE, NOW)


def test_composite_conflicting_event_ids_rejected():
    with pytest.raises(SourceError, match="Conflicting duplicate events"):
        CompositeSnapshotSource(
            [
                MemorySource(snapshot(events=[Event(id="e", kind=kind, occurred_at=NOW)]))
                for kind in ("clicked", "opened")
            ]
        ).collect("tenant-a", SINCE, NOW)


def test_composite_conflicting_stock_cannot_be_recommended():
    product = Product(
        id="p",
        title="Product",
        url="https://example.test/p",
        price=Decimal(10),
        currency="USD",
        inventory=10,
        available=True,
    )
    changed = product.model_copy(update={"inventory": 0})
    result = CompositeSnapshotSource(
        [
            MemorySource(snapshot(products=[product])),
            MemorySource(snapshot(products=[changed])),
        ]
    ).collect("tenant-a", SINCE, NOW)
    assert not result.products[0].available


def test_http_retry_budget_and_errors_do_not_echo_provider_body():
    requests = []

    def handler(request):
        requests.append(request)
        return httpx.Response(503, text="SECRET_TOKEN private@example.test")

    transport = ReadOnlyHttpClient(
        httpx.Client(transport=httpx.MockTransport(handler)), sleeper=lambda _: None
    )
    with pytest.raises(SourceError) as error:
        transport.request("GET", "https://shop.test/data")
    assert len(requests) == 3
    assert "SECRET_TOKEN" not in str(error.value)
    assert "private@example.test" not in str(error.value)


def connection(nodes, next_cursor=None):
    return {
        "nodes": nodes,
        "pageInfo": {
            "hasNextPage": next_cursor is not None,
            "endCursor": next_cursor,
        },
    }


def test_shopify_cursor_pagination_exact_variant_ids_and_consent(monkeypatch):
    monkeypatch.setenv("TEST_SHOPIFY_TOKEN", "secret-value")
    seen = []

    def handler(request):
        assert request.method == "POST"
        assert request.headers["X-Shopify-Access-Token"] == "secret-value"
        assert "/2026-10/graphql.json" in str(request.url)
        payload = json.loads(request.content)
        query, variables = payload["query"], payload["variables"]
        seen.append((query, variables))
        if "PremiumShop " in query:
            data = {"shop": {"currencyCode": "USD"}}
        elif "PremiumCustomers" in query:
            if variables["after"] is None:
                data = {
                    "customers": connection(
                        [
                            {
                                "id": "customer-1",
                                "firstName": "Test",
                                "defaultEmailAddress": {
                                    "emailAddress": "test@example.test",
                                    "marketingState": "SUBSCRIBED",
                                    "marketingUpdatedAt": NOW.isoformat(),
                                },
                            }
                        ],
                        "next",
                    )
                }
            else:
                assert variables["after"] == "next"
                data = {
                    "customers": connection(
                        [
                            {
                                "id": "customer-2",
                                "firstName": None,
                                "defaultEmailAddress": None,
                            }
                        ]
                    )
                }
        elif "PremiumVariants" in query:
            data = {
                "productVariants": connection(
                    [
                        {
                            "id": "variant-1",
                            "title": "Small",
                            "price": "25.40",
                            "inventoryQuantity": 4,
                            "availableForSale": True,
                            "product": {
                                "title": "Shirt",
                                "status": "ACTIVE",
                                "onlineStoreUrl": "https://shop.test/products/shirt",
                                "productType": "Clothing",
                            },
                        }
                    ]
                )
            }
        elif "PremiumOrders" in query:
            assert "created_at:" in variables["query"]
            data = {
                "orders": connection(
                    [
                        {
                            "id": "order-1",
                            "createdAt": (NOW - timedelta(days=1)).isoformat(),
                            "customer": {"id": "customer-1"},
                            "displayFinancialStatus": "PAID",
                            "cancelledAt": None,
                            "totalPriceSet": {
                                "shopMoney": {"amount": "25.40", "currencyCode": "USD"}
                            },
                            "totalRefundedSet": {
                                "shopMoney": {"amount": "0", "currencyCode": "USD"}
                            },
                            "totalDiscountsSet": {
                                "shopMoney": {"amount": "0", "currencyCode": "USD"}
                            },
                        }
                    ]
                )
            }
        elif "PremiumOrderProducts" in query:
            data = {"order": {"lineItems": connection([{"variant": {"id": "variant-1"}}])}}
        else:
            pytest.fail("Unexpected GraphQL operation")
        return httpx.Response(200, json={"data": data})

    source = ShopifySnapshotSource(
        {"shop_domain": "test.myshopify.com", "token_env": "TEST_SHOPIFY_TOKEN"},
        httpx.Client(transport=httpx.MockTransport(handler)),
    )
    result = source.collect("tenant-a", SINCE, NOW)
    assert len(result.customers) == 2
    assert result.customers[0].marketing_consent is True
    assert result.customers[1].marketing_consent is None
    assert result.orders[0].product_ids == [result.products[0].id]
    assert result.products[0].price == Decimal("25.40")
    assert not result.coverage["events"]
    assert not result.events


def test_shopify_graphql_error_does_not_leak_body(monkeypatch):
    monkeypatch.setenv("SHOPIFY_ADMIN_TOKEN", "private-secret")
    source = ShopifySnapshotSource(
        {"shop_domain": "test.myshopify.com"},
        httpx.Client(
            transport=httpx.MockTransport(
                lambda _: httpx.Response(
                    200,
                    json={
                        "errors": [{"message": "private-secret private@example.test"}],
                    },
                )
            ),
        ),
    )
    with pytest.raises(SourceError) as error:
        source.collect("tenant-a", SINCE, NOW)
    assert "private-secret" not in str(error.value)


def test_shopify_page_limit_fails_closed(monkeypatch):
    monkeypatch.setenv("SHOPIFY_ADMIN_TOKEN", "secret")

    def handler(request):
        payload = json.loads(request.content)
        data = (
            {"shop": {"currencyCode": "USD"}}
            if "PremiumShop " in payload["query"]
            else {"customers": connection([], "next")}
        )
        return httpx.Response(200, json={"data": data})

    source = ShopifySnapshotSource(
        {"shop_domain": "test.myshopify.com", "max_pages": 1},
        httpx.Client(transport=httpx.MockTransport(handler)),
    )
    with pytest.raises(SourceError, match="incomplete"):
        source.collect("tenant-a", SINCE, NOW)


def test_woocommerce_pages_consent_and_variant_product_ids(monkeypatch):
    monkeypatch.setenv("WOOCOMMERCE_KEY", "key")
    monkeypatch.setenv("WOOCOMMERCE_SECRET", "secret")
    seen = []

    def handler(request):
        seen.append(request)
        assert request.method == "GET"
        assert request.headers["authorization"].startswith("Basic ")
        assert "consumer_secret" not in str(request.url)
        if request.url.path.endswith("/orders"):
            data = [
                {
                    "id": 10,
                    "customer_id": 1,
                    "date_created_gmt": "2026-01-14T12:00:00",
                    "total": "30.00",
                    "currency": "USD",
                    "status": "completed",
                    "discount_total": "2.00",
                    "line_items": [{"product_id": 100, "variation_id": 101}],
                    "refunds": [{"total": "-5.00"}],
                }
            ]
            pages = "1"
        elif request.url.path.endswith("/customers"):
            page = int(request.url.params["page"])
            data = [{"id": page, "email": f"c{page}@example.test", "first_name": "Test"}]
            pages = "2"
        elif request.url.path.endswith("/products"):
            data = [
                {
                    "id": 100,
                    "type": "variable",
                    "status": "publish",
                    "name": "Shirt",
                    "permalink": "https://shop.test/shirt",
                }
            ]
            pages = "1"
        elif request.url.path.endswith("/variations"):
            data = [
                {
                    "id": 101,
                    "status": "publish",
                    "price": "30.00",
                    "purchasable": True,
                    "stock_quantity": 4,
                    "stock_status": "instock",
                    "attributes": [],
                }
            ]
            pages = "1"
        else:
            pytest.fail("Unexpected WooCommerce endpoint")
        return httpx.Response(200, json=data, headers={"X-WP-TotalPages": pages})

    source = WooCommerceSnapshotSource(
        {"base_url": "https://shop.test", "currency": "USD"},
        httpx.Client(transport=httpx.MockTransport(handler)),
    )
    result = source.collect("tenant-a", SINCE, NOW)
    assert len(result.customers) == 2
    assert all(c.marketing_consent is None for c in result.customers)
    assert result.orders[0].product_ids == ["101"]
    assert result.products[0].id == "101"
    assert result.orders[0].refunded == Decimal("5.00")
    assert result.orders[0].status == "paid"
    assert result.coverage["consent"] is False


def test_woocommerce_rejects_redirect_and_missing_currency(monkeypatch):
    monkeypatch.setenv("WOOCOMMERCE_KEY", "key")
    monkeypatch.setenv("WOOCOMMERCE_SECRET", "secret")
    client = httpx.Client(
        transport=httpx.MockTransport(
            lambda _: httpx.Response(302, headers={"location": "https://other.test"}),
        )
    )
    with pytest.raises(SourceError, match="302"):
        WooCommerceSnapshotSource(
            {"base_url": "https://shop.test", "currency": "USD"}, client
        ).collect("tenant-a", SINCE, NOW)


@pytest.mark.parametrize(
    "url", ["http://shop.test", "https://key:secret@shop.test", "https://shop.test?token=secret"]
)
def test_source_urls_must_not_embed_credentials(url):
    with pytest.raises(SourceError):
        WooCommerceSnapshotSource({"base_url": url, "currency": "USD"})
