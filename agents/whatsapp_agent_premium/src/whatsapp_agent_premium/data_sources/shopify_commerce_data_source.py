"""Shopify commerce data source."""

from __future__ import annotations

import re
from decimal import Decimal

import httpx

from whatsapp_agent_premium.data_models.application_exceptions import (
    ConfigurationError,
    DataCollectionError,
)
from whatsapp_agent_premium.data_models.collected_client_data import CollectedClientData
from whatsapp_agent_premium.data_models.commerce_records import (
    CatalogProduct,
    CustomerContact,
    CustomerOrder,
)
from whatsapp_agent_premium.data_models.conversation_records import CustomerActivityEvent
from whatsapp_agent_premium.data_models.time_windows import TimeWindow, get_current_utc_time
from whatsapp_agent_premium.data_sources.authenticated_http_reads import (
    AuthenticatedReadOnlyHttpClient,
)


class ShopifyCommerceReadQueries:
    SHOP = "query PremiumShop { shop { currencyCode } }"
    CUSTOMERS = """query PremiumCustomers($after: String) {
      customers(first: 100, after: $after) {
        nodes { id defaultPhoneNumber { phoneNumber } defaultAddress { countryCodeV2 } }
        pageInfo { hasNextPage endCursor }
      }
    }"""
    VARIANTS = """query PremiumVariants($after: String) {
      productVariants(first: 100, after: $after) {
        nodes { id title price availableForSale
          product { title status onlineStoreUrl productType }
        }
        pageInfo { hasNextPage endCursor }
      }
    }"""
    ORDERS = """query PremiumOrders($after: String, $query: String!) {
      orders(first: 100, after: $after, query: $query, sortKey: CREATED_AT) {
        nodes { id createdAt customer { id } checkoutToken displayFinancialStatus cancelledAt
          totalPriceSet { shopMoney { amount currencyCode } }
          totalRefundedSet { shopMoney { amount currencyCode } }
        }
        pageInfo { hasNextPage endCursor }
      }
    }"""
    ORDER_ITEMS = """query PremiumOrderItems($id: ID!, $after: String) {
      order(id: $id) { lineItems(first: 100, after: $after) {
        nodes { variant { id } } pageInfo { hasNextPage endCursor }
      } }
    }"""
    CHECKOUTS = """query PremiumCheckouts($after: String, $query: String!) {
      abandonedCheckouts(first: 100, after: $after, query: $query, sortKey: CREATED_AT) {
        nodes { id createdAt updatedAt completedAt customer { id } }
        pageInfo { hasNextPage endCursor }
      }
    }"""
    CHECKOUT_ITEMS = """query PremiumCheckoutItems($id: ID!, $after: String) {
      node(id: $id) { ... on AbandonedCheckout {
        lineItems(first: 100, after: $after) {
          nodes { variant { id } } pageInfo { hasNextPage endCursor }
        }
      } }
    }"""
    RECOVERY_URL = """query PremiumCheckoutUrl($id: ID!) {
      node(id: $id) { ... on AbandonedCheckout { abandonedCheckoutUrl } }
    }"""


class ShopifyCommerceDataSource:
    """Collect current catalog/contacts and bounded observed order/checkout history.

    Native Shopify email/SMS subscriptions do not imply WhatsApp permission.
    The adapter deliberately avoids automatic phone-to-conversation identity joins.
    """

    def __init__(self, options: dict, token: str, client: httpx.Client | None = None):
        domain = str(options.get("shop_domain", ""))
        version = str(options.get("api_version", "2026-10"))
        if not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9-]*\.myshopify\.com", domain):
            raise ConfigurationError("shop_domain must be a canonical myshopify.com hostname")
        if not re.fullmatch(r"20\d{2}-(01|04|07|10)", version):
            raise ConfigurationError("Shopify api_version must be a stable YYYY-MM version")
        if not token:
            raise ConfigurationError("Shopify token required")
        self.url = f"https://{domain}/admin/api/{version}/graphql.json"
        self.headers = {"X-Shopify-Access-Token": token}
        self.max_pages = int(options.get("max_pages", 100))
        if not 1 <= self.max_pages <= 1000:
            raise ConfigurationError("Shopify max_pages must be 1..1000")
        self.include_checkouts = options.get("include_checkouts", True)
        self.include_recovery_urls = options.get("include_recovery_urls", False)
        self.http = AuthenticatedReadOnlyHttpClient(client)

    def collect_client_data(self, tenant_id: str, window: TimeWindow) -> CollectedClientData:
        """Return tenant-scoped client records for the requested period; do not send messages."""
        started = get_current_utc_time()
        try:
            currency = self._execute_read_only_shopify_query(ShopifyCommerceReadQueries.SHOP, {})[
                "shop"
            ]["currencyCode"]
            customers = self._iterate_shopify_result_pages(
                "customers", ShopifyCommerceReadQueries.CUSTOMERS
            )
            variants = self._iterate_shopify_result_pages(
                "productVariants", ShopifyCommerceReadQueries.VARIANTS
            )
            date_filter = (
                f"created_at:>='{window.start.isoformat()}' created_at:<'{window.end.isoformat()}'"
            )
            order_nodes = self._iterate_shopify_result_pages(
                "orders", ShopifyCommerceReadQueries.ORDERS, {"query": date_filter}
            )
            contacts = [
                CustomerContact(
                    id=node["id"],
                    customer_id=node["id"],
                    phone=(node.get("defaultPhoneNumber") or {}).get("phoneNumber"),
                    country=(node.get("defaultAddress") or {}).get("countryCodeV2"),
                )
                for node in customers
            ]
            products = [
                self._normalize_shopify_product_variant(node, currency) for node in variants
            ]
            orders = [self._normalize_shopify_order(node) for node in order_nodes]
            events = []
            if self.include_checkouts:
                update_filter = f"updated_at:>='{window.start.isoformat()}' updated_at:<'{window.end.isoformat()}'"
                checkouts = self._iterate_shopify_result_pages(
                    "abandonedCheckouts",
                    ShopifyCommerceReadQueries.CHECKOUTS,
                    {"query": update_filter},
                )
                events = [
                    self._normalize_shopify_abandoned_checkout(node, started) for node in checkouts
                ]
        except DataCollectionError:
            raise
        except (KeyError, TypeError, ValueError):
            raise DataCollectionError(
                "Shopify response failed canonical record validation"
            ) from None
        return CollectedClientData(
            tenant_id=tenant_id,
            collected_at=started,
            contacts=contacts,
            products=products,
            orders=orders,
            events=events,
            capabilities={
                "contacts": True,
                "products": True,
                "orders": True,
                "checkouts": bool(self.include_checkouts),
                "messages": False,
                "read_receipts": False,
                "interactions": False,
            },
            warnings=[
                "WhatsApp history and consent require a separate plugin export/feed; Shopify Admin does not expose this private ledger.",
                "Order retention metrics describe observed history only; access beyond 60 days requires read_all_orders.",
                "Catalog prices are shop-currency default-market values, not customer-specific prices.",
                "Shopify customer records are not proof of WhatsApp identity or marketing consent.",
                "Abandoned checkout IDs are not webhook checkout tokens; correlation requires an explicit authoritative token feed.",
            ],
        )

    def _execute_read_only_shopify_query(self, query: str, variables: dict):
        payload = self.http.request_read_only_json_response(
            "POST", self.url, headers=self.headers, json={"query": query, "variables": variables}
        )
        if not isinstance(payload, dict) or payload.get("errors"):
            raise DataCollectionError(
                "Shopify GraphQL read rejected; check scopes, permissions and API version"
            )
        data = payload.get("data")
        if not isinstance(data, dict):
            raise DataCollectionError("Shopify GraphQL response lacks data")
        return data

    def _iterate_shopify_result_pages(self, key, query, variables=None, parent=None):
        cursor, seen, result = None, set(), []
        for _ in range(self.max_pages):
            data = self._execute_read_only_shopify_query(
                query, {**(variables or {}), "after": cursor}
            )
            if parent:
                data = data[parent]
            page = data[key]
            if not isinstance(page.get("nodes"), list):
                raise DataCollectionError("Shopify connection lacks nodes")
            result.extend(page["nodes"])
            info = page["pageInfo"]
            if not info["hasNextPage"]:
                return result
            cursor = info.get("endCursor")
            if not cursor or cursor in seen:
                raise DataCollectionError("Shopify missing or repeated pagination cursor")
            seen.add(cursor)
        raise DataCollectionError("Shopify page limit reached; snapshot incomplete")

    @staticmethod
    def _normalize_shopify_product_variant(node, currency):
        parent = node["product"]
        title = parent["title"]
        if node.get("title") and node["title"] != "Default Title":
            title += f" — {node['title']}"
        url = parent.get("onlineStoreUrl")
        return CatalogProduct(
            id=node["id"],
            title=title,
            price=Decimal(node["price"]),
            currency=currency,
            available=bool(node["availableForSale"])
            and parent["status"] == "ACTIVE"
            and bool(url and url.startswith("https://")),
            url=url,
            category=parent.get("productType") or None,
        )

    def _normalize_shopify_order(self, node):
        items = self._iterate_shopify_result_pages(
            "lineItems", ShopifyCommerceReadQueries.ORDER_ITEMS, {"id": node["id"]}, "order"
        )
        money = node["totalPriceSet"]["shopMoney"]
        status = (node.get("displayFinancialStatus") or "unknown").lower()
        if status == "partially_refunded":
            status = "paid"
        if node.get("cancelledAt"):
            status = "cancelled"
        return CustomerOrder(
            id=node["id"],
            customer_id=(node.get("customer") or {}).get("id") or f"guest-order:{node['id']}",
            created_at=node["createdAt"],
            total=money["amount"],
            currency=money["currencyCode"],
            refunded=node["totalRefundedSet"]["shopMoney"]["amount"],
            status=status,
            checkout_token=node.get("checkoutToken"),
            product_ids=list(dict.fromkeys(i["variant"]["id"] for i in items if i.get("variant"))),
        )

    def _normalize_shopify_abandoned_checkout(self, node, checked_at):
        items = self._iterate_shopify_result_pages(
            "lineItems", ShopifyCommerceReadQueries.CHECKOUT_ITEMS, {"id": node["id"]}, "node"
        )
        data = {
            "checkout_id": node["id"],
            "created_at": node["createdAt"],
            "checked_at": checked_at.isoformat(),
            "completed": bool(node.get("completedAt")),
            "requires_token_correlation": True,
        }
        if self.include_recovery_urls:
            url_data = self._execute_read_only_shopify_query(
                ShopifyCommerceReadQueries.RECOVERY_URL, {"id": node["id"]}
            )
            data["recovery_url"] = url_data["node"]["abandonedCheckoutUrl"]
        return CustomerActivityEvent(
            id=f"shopify-checkout:{node['id']}:{node['updatedAt']}",
            kind="checkout.completed" if node.get("completedAt") else "checkout.abandoned",
            occurred_at=node.get("completedAt") or node["updatedAt"],
            customer_id=(node.get("customer") or {}).get("id"),
            product_ids=list(dict.fromkeys(i["variant"]["id"] for i in items if i.get("variant"))),
            data=data,
        )
