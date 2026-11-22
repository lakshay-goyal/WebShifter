"""Regression coverage for shopify read only collection."""

import json

import httpx
import pytest

from whatsapp_agent_premium.data_models.application_exceptions import (
    DataCollectionError,
)
from whatsapp_agent_premium.data_models.time_windows import TimeWindow
from whatsapp_agent_premium.data_sources.shopify_commerce_data_source import (
    ShopifyCommerceDataSource,
)

WINDOW = TimeWindow(start="2026-11-01T00:00:00Z", end="2026-11-22T00:00:00Z")


def shopify_responder(request):
    data = json.loads(request.content)
    query = data["query"]
    page = {"nodes": [], "pageInfo": {"hasNextPage": False, "endCursor": None}}
    if "PremiumShop" in query:
        return httpx.Response(200, json={"data": {"shop": {"currencyCode": "INR"}}})
    if "PremiumCustomers" in query:
        page["nodes"] = [
            {
                "id": "customer:1",
                "phone": "+919123456789",
                "defaultAddress": {"countryCodeV2": "IN"},
            }
        ]
        key = "customers"
    elif "PremiumVariants" in query:
        page["nodes"] = [
            {
                "id": "variant:1",
                "title": "Default Title",
                "price": "100.00",
                "availableForSale": True,
                "product": {
                    "title": "Shoe",
                    "status": "ACTIVE",
                    "onlineStoreUrl": "https://store.example/shoe",
                    "productType": "shoes",
                },
            }
        ]
        key = "productVariants"
    elif "PremiumOrders" in query:
        key = "orders"
    else:
        key = "abandonedCheckouts"
    return httpx.Response(200, json={"data": {key: page}})


def test_shopify_does_not_grant_whatsapp_consent():
    source = ShopifyCommerceDataSource(
        {"shop_domain": "demo.myshopify.com"},
        "token",
        client=httpx.Client(transport=httpx.MockTransport(shopify_responder)),
    )
    result = source.collect_client_data("store", WINDOW)
    assert result.contacts[0].marketing_consent == "unknown"
    assert result.contacts[0].identity_verified is False
    assert result.products[0].id == "variant:1"
    assert result.capabilities["messages"] is False


def test_shopify_rejects_graphql_errors_even_with_data():
    client = httpx.Client(
        transport=httpx.MockTransport(
            lambda r: httpx.Response(
                200,
                json={"data": {"shop": {"currencyCode": "INR"}}, "errors": [{"message": "denied"}]},
            )
        )
    )
    with pytest.raises(DataCollectionError, match="GraphQL"):
        ShopifyCommerceDataSource(
            {"shop_domain": "demo.myshopify.com"}, "token", client=client
        ).collect_client_data("store", WINDOW)


def test_shopify_repeated_cursor_refuses_partial_data():
    def respond(request):
        query = json.loads(request.content)["query"]
        if "PremiumShop" in query:
            return httpx.Response(200, json={"data": {"shop": {"currencyCode": "INR"}}})
        return httpx.Response(
            200,
            json={
                "data": {
                    "customers": {
                        "nodes": [],
                        "pageInfo": {"hasNextPage": True, "endCursor": "same"},
                    }
                }
            },
        )

    with pytest.raises(DataCollectionError, match="repeated"):
        ShopifyCommerceDataSource(
            {"shop_domain": "demo.myshopify.com"},
            "token",
            client=httpx.Client(transport=httpx.MockTransport(respond)),
        ).collect_client_data("store", WINDOW)


def test_shopify_nested_items_and_recovered_checkout_are_not_truncated():
    def connection(nodes, more=False, cursor=None):
        return {"nodes": nodes, "pageInfo": {"hasNextPage": more, "endCursor": cursor}}

    def respond(request):
        payload = json.loads(request.content)
        query, variables = payload["query"], payload["variables"]
        if "PremiumShop" in query:
            data = {"shop": {"currencyCode": "INR"}}
        elif "PremiumCustomers" in query:
            data = {"customers": connection([])}
        elif "PremiumVariants" in query:
            data = {"productVariants": connection([])}
        elif "PremiumOrders" in query:
            data = {
                "orders": connection(
                    [
                        {
                            "id": "order:1",
                            "createdAt": "2026-11-10T00:00:00Z",
                            "customer": {"id": "customer:1"},
                            "checkoutToken": "opaque-token",
                            "displayFinancialStatus": "PARTIALLY_REFUNDED",
                            "cancelledAt": None,
                            "totalPriceSet": {
                                "shopMoney": {"amount": "200", "currencyCode": "INR"}
                            },
                            "totalRefundedSet": {
                                "shopMoney": {"amount": "20", "currencyCode": "INR"}
                            },
                        }
                    ]
                )
            }
        elif "PremiumOrderItems" in query:
            page = (
                connection([{"variant": {"id": "variant:2"}}])
                if variables["after"]
                else connection([{"variant": {"id": "variant:1"}}], True, "next-item")
            )
            data = {"order": {"lineItems": page}}
        elif "PremiumCheckoutItems" in query:
            data = {"node": {"lineItems": connection([{"variant": {"id": "variant:1"}}])}}
        else:
            data = {
                "abandonedCheckouts": connection(
                    [
                        {
                            "id": "checkout:1",
                            "createdAt": "2026-11-09T00:00:00Z",
                            "updatedAt": "2026-11-10T00:00:00Z",
                            "completedAt": "2026-11-10T00:00:00Z",
                            "customer": {"id": "customer:1"},
                        }
                    ]
                )
            }
        return httpx.Response(200, json={"data": data})

    result = ShopifyCommerceDataSource(
        {"shop_domain": "demo.myshopify.com"},
        "secret",
        client=httpx.Client(transport=httpx.MockTransport(respond)),
    ).collect_client_data("store", WINDOW)
    assert result.orders[0].product_ids == ["variant:1", "variant:2"]
    assert result.orders[0].checkout_token == "opaque-token"
    assert result.orders[0].status == "paid"
    assert str(result.orders[0].refunded) == "20"
    assert result.events[0].kind == "checkout.completed"
    assert result.events[0].checkout_token is None
    assert result.events[0].data["requires_token_correlation"]
