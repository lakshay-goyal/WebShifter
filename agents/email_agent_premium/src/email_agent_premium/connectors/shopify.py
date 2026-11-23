"""Shopify Admin GraphQL collector, with complete cursor pagination and no mutations."""

from __future__ import annotations

import re
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any

import httpx

from ..domain import Customer, Order, Product, Snapshot
from .http import ReadOnlyHttpClient, SourceError, SourceOptions


class ShopifyQueries:
    SHOP = "query PremiumShop { shop { currencyCode } }"
    CUSTOMERS = """query PremiumCustomers($after: String) {
      customers(first: 100, after: $after) {
        nodes { id firstName defaultEmailAddress {
          emailAddress marketingState marketingUpdatedAt
        } }
        pageInfo { hasNextPage endCursor }
      }
    }"""
    VARIANTS = """query PremiumVariants($after: String) {
      productVariants(first: 100, after: $after) {
        nodes { id title price inventoryQuantity availableForSale
          product { title status onlineStoreUrl productType }
        }
        pageInfo { hasNextPage endCursor }
      }
    }"""
    ORDERS = """query PremiumOrders($after: String, $query: String!) {
      orders(first: 100, after: $after, query: $query, sortKey: CREATED_AT) {
        nodes { id createdAt customer { id } displayFinancialStatus cancelledAt
          totalPriceSet { shopMoney { amount currencyCode } }
          totalRefundedSet { shopMoney { amount currencyCode } }
          totalDiscountsSet { shopMoney { amount currencyCode } }
        }
        pageInfo { hasNextPage endCursor }
      }
    }"""
    LINE_ITEMS = """query PremiumOrderProducts($id: ID!, $after: String) {
      order(id: $id) {
        lineItems(first: 100, after: $after) {
          nodes { variant { id } }
          pageInfo { hasNextPage endCursor }
        }
      }
    }"""


class ShopifySnapshotSource:
    """Fetch customer state, variant catalog and bounded order history.

    Options: shop_domain, token_env, api_version (default 2026-10), max_pages.
    Credentials are resolved at collection time, never serialized into reports.
    """

    def __init__(self, options: dict[str, Any], client: httpx.Client | None = None) -> None:
        self.options = dict(options)
        domain = str(options.get("shop_domain", ""))
        if not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9-]*\.myshopify\.com", domain):
            raise SourceError("shop_domain must be a canonical myshopify.com hostname")
        version = str(options.get("api_version", "2026-10"))
        if not re.fullmatch(r"20\d{2}-(01|04|07|10)", version):
            raise SourceError("api_version must be a stable Shopify YYYY-MM version")
        self.url = f"https://{domain}/admin/api/{version}/graphql.json"
        self.max_pages = SourceOptions.page_limit(options)
        self.http = ReadOnlyHttpClient(client)

    def collect(self, tenant_id: str, since: datetime, until: datetime) -> Snapshot:
        collected_at = datetime.now(UTC)
        if since.tzinfo is None or until.tzinfo is None or until <= since:
            raise SourceError("Collection window must contain ordered, timezone-aware timestamps")
        headers = {
            "X-Shopify-Access-Token": SourceOptions.secret(
                str(self.options.get("token_env", "SHOPIFY_ADMIN_TOKEN")),
            ),
        }
        try:
            shop = self._query(ShopifyQueries.SHOP, {}, headers)["shop"]
            currency = str(shop["currencyCode"])
            customer_nodes = self._pages("customers", ShopifyQueries.CUSTOMERS, {}, headers)
            variant_nodes = self._pages("productVariants", ShopifyQueries.VARIANTS, {}, headers)
            query = f"created_at:>='{since.isoformat()}' created_at:<'{until.isoformat()}'"
            order_nodes = self._pages("orders", ShopifyQueries.ORDERS, {"query": query}, headers)
            customers = [self._customer(node) for node in customer_nodes]
            products = [self._product(node, currency) for node in variant_nodes]
            orders = [self._order(node, headers) for node in order_nodes]
        except (KeyError, TypeError, ValueError):
            raise SourceError("Shopify response failed normalized record validation") from None
        return Snapshot(
            tenant_id=tenant_id,
            collected_at=collected_at,
            customers=customers,
            products=products,
            orders=orders,
            source="shopify",
            coverage={
                "customers": True,
                "products": True,
                "orders": True,
                "messages": False,
                "events": False,
                "workflows": False,
            },
            warnings=[
                "Shopify Admin does not supply this plugin's email engagement ledger; add an export or provider event source.",
                "Order history is limited by granted Shopify access (normally 60 days without read_all_orders). RFM and lifetime metrics describe observed history only.",
                "Catalog prices use shop currency and default market; no customer-specific market pricing is inferred.",
                "Guest orders have synthetic order-scoped identities; no email-based customer identity join is attempted.",
            ],
        )

    def _query(
        self, query: str, variables: dict[str, Any], headers: dict[str, str]
    ) -> dict[str, Any]:
        for attempt in range(3):
            payload = self.http.json(
                self.http.request(
                    "POST",
                    self.url,
                    headers=headers,
                    json={"query": query, "variables": variables},
                )
            )
            if not isinstance(payload, dict):
                raise SourceError("Shopify response must be an object")
            errors = payload.get("errors")
            if errors:
                throttled = all(
                    isinstance(e, dict) and e.get("extensions", {}).get("code") == "THROTTLED"
                    for e in errors
                )
                if throttled and attempt < 2:
                    self.http.sleeper(0.25 * 2**attempt)
                    continue
                raise SourceError("Shopify GraphQL rejected the read; check scopes and API version")
            data = payload.get("data")
            if not isinstance(data, dict):
                raise SourceError("Shopify response lacks data")
            return data
        raise SourceError("Shopify query exhausted retry budget")

    def _pages(
        self,
        connection: str,
        query: str,
        variables: dict[str, Any],
        headers: dict[str, str],
        parent: str | None = None,
    ) -> list[dict[str, Any]]:
        cursor = None
        seen: set[str] = set()
        result: list[dict[str, Any]] = []
        for _ in range(self.max_pages):
            data = self._query(query, {**variables, "after": cursor}, headers)
            if parent:
                data = data[parent]
            page = data[connection]
            if not isinstance(page.get("nodes"), list):
                raise SourceError("Shopify connection lacks nodes")
            result.extend(page["nodes"])
            info = page["pageInfo"]
            if not info["hasNextPage"]:
                return result
            cursor = info.get("endCursor")
            if not cursor or cursor in seen:
                raise SourceError("Shopify returned a missing or repeated pagination cursor")
            seen.add(cursor)
        raise SourceError("Shopify page limit reached; snapshot is incomplete")

    @staticmethod
    def _customer(node: dict[str, Any]) -> Customer:
        email = node.get("defaultEmailAddress") or {}
        state = email.get("marketingState")
        consent = True if state == "SUBSCRIBED" else (False if state else None)
        return Customer(
            id=node["id"],
            email=email.get("emailAddress"),
            first_name=node.get("firstName") or "",
            marketing_consent=consent,
            consent_updated_at=email.get("marketingUpdatedAt"),
            traits={"source": "shopify", "marketing_state": state},
        )

    @staticmethod
    def _product(node: dict[str, Any], currency: str) -> Product:
        product = node["product"]
        url = product.get("onlineStoreUrl") or ""
        variant_title = node.get("title") or ""
        title = product["title"]
        if variant_title and variant_title != "Default Title":
            title = f"{title} — {variant_title}"
        available = bool(node.get("availableForSale")) and product["status"] == "ACTIVE"
        return Product(
            id=node["id"],
            title=title,
            url=url,
            price=Decimal(node["price"]),
            currency=currency,
            inventory=node.get("inventoryQuantity"),
            available=available and url.startswith("https://"),
            categories=[product["productType"]] if product.get("productType") else [],
        )

    def _order(self, node: dict[str, Any], headers: dict[str, str]) -> Order:
        items = self._pages(
            "lineItems", ShopifyQueries.LINE_ITEMS, {"id": node["id"]}, headers, parent="order"
        )
        customer = node.get("customer") or {}
        money = node["totalPriceSet"]["shopMoney"]
        status = str(node.get("displayFinancialStatus") or "unknown").lower()
        if status in {"paid", "partially_refunded"}:
            status = "paid"
        if node.get("cancelledAt"):
            status = "cancelled"
        return Order(
            id=node["id"],
            customer_id=customer.get("id") or f"guest-order:{node['id']}",
            occurred_at=node["createdAt"],
            total=Decimal(money["amount"]),
            currency=money["currencyCode"],
            status=status,
            refunded=Decimal(node["totalRefundedSet"]["shopMoney"]["amount"]),
            discount=Decimal(node["totalDiscountsSet"]["shopMoney"]["amount"]),
            product_ids=list(
                dict.fromkeys(item["variant"]["id"] for item in items if item.get("variant"))
            ),
        )

    def close(self) -> None:
        self.http.close()
