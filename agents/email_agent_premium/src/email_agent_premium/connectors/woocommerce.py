"""WooCommerce REST v3 collector. WordPress plugins remain unchanged."""

from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal
from typing import Any

import httpx

from ..domain import Customer, Order, Product, Snapshot
from .http import ReadOnlyHttpClient, SourceError, SourceOptions


class WooCommerceSnapshotSource:
    """Options: base_url, key_env, secret_env, currency, max_pages.

    WooCommerce does not define a universal marketing-consent field. Consent must
    come from an explicitly normalized, dated consent export, never a billing email.
    """

    def __init__(self, options: dict[str, Any], client: httpx.Client | None = None) -> None:
        self.options = dict(options)
        self.base_url = SourceOptions.https_url(str(options.get("base_url", "")))
        self.api_url = f"{self.base_url}/wp-json/wc/v3"
        self.max_pages = SourceOptions.page_limit(options)
        self.http = ReadOnlyHttpClient(client)

    def collect(self, tenant_id: str, since: datetime, until: datetime) -> Snapshot:
        collected_at = datetime.now(UTC)
        if since.tzinfo is None or until.tzinfo is None or until <= since:
            raise SourceError("Collection window must contain ordered, timezone-aware timestamps")
        auth = httpx.BasicAuth(
            SourceOptions.secret(str(self.options.get("key_env", "WOOCOMMERCE_KEY"))),
            SourceOptions.secret(str(self.options.get("secret_env", "WOOCOMMERCE_SECRET"))),
        )
        try:
            nodes = self._pages(
                "orders",
                auth,
                {
                    "after": since.astimezone(UTC).isoformat(),
                    "before": until.astimezone(UTC).isoformat(),
                    "dates_are_gmt": "true",
                    "orderby": "date",
                    "order": "asc",
                },
            )
            customer_nodes = self._pages("customers", auth)
            product_nodes = self._pages("products", auth)
            currency = str(self.options.get("currency", ""))
            if not currency:
                # Order currency is not a reliable source of the store's catalog currency.
                raise SourceError("WooCommerce source requires explicit catalog currency")
            products: list[Product] = []
            for node in product_nodes:
                if node.get("type") == "variable":
                    for variant in self._pages(f"products/{int(node['id'])}/variations", auth):
                        products.append(self._variant(node, variant, currency))
                else:
                    products.append(self._product(node, currency))
            orders = [self._order(node) for node in nodes]
            # APIs may include boundary records; normalize to the half-open window.
            orders = [o for o in orders if since <= o.occurred_at < until]
            customers = [
                Customer(
                    id=str(n["id"]),
                    email=n.get("email"),
                    first_name=n.get("first_name") or "",
                    marketing_consent=None,
                    traits={"source": "woocommerce"},
                )
                for n in customer_nodes
            ]
        except (KeyError, TypeError, ValueError):
            raise SourceError("WooCommerce response failed normalized record validation") from None
        return Snapshot(
            tenant_id=tenant_id,
            collected_at=collected_at,
            customers=customers,
            products=products,
            orders=orders,
            source="woocommerce",
            coverage={
                "customers": True,
                "products": True,
                "orders": True,
                "messages": False,
                "events": False,
                "workflows": False,
                "consent": False,
            },
            warnings=[
                "WooCommerce billing/account email is not marketing permission; add an authoritative consent export before marketing sends.",
                "WordPress email plugin engagement and workflow state require separate normalized exports; no plugin analytics endpoint is assumed.",
                "Catalog prices use configured store currency; regional tax and customer-specific pricing are not inferred.",
                "RFM and lifetime metrics cover observed order history; guest orders are not automatically joined to customer accounts.",
            ],
        )

    def _pages(
        self, resource: str, auth: httpx.BasicAuth, params: dict[str, Any] | None = None
    ) -> list[dict[str, Any]]:
        result: list[dict[str, Any]] = []
        for page in range(1, self.max_pages + 1):
            response = self.http.request(
                "GET",
                f"{self.api_url}/{resource}",
                auth=auth,
                params={**(params or {}), "page": page, "per_page": 100},
            )
            payload = self.http.json(response)
            if not isinstance(payload, list):
                raise SourceError("WooCommerce collection response must be an array")
            if not all(isinstance(item, dict) for item in payload):
                raise SourceError("WooCommerce collection contains an invalid record")
            result.extend(payload)
            pages = response.headers.get("X-WP-TotalPages")
            if pages is not None:
                try:
                    total_pages = int(pages)
                except ValueError:
                    raise SourceError("WooCommerce pagination header is invalid") from None
                if page >= total_pages:
                    return result
            elif len(payload) < 100:
                return result
        raise SourceError("WooCommerce page limit reached; snapshot is incomplete")

    @staticmethod
    def _product(node: dict[str, Any], currency: str) -> Product:
        # External/grouped products need an explicit purchasable recommendation adapter.
        available = (
            node.get("type") == "simple"
            and node.get("status") == "publish"
            and node.get("purchasable") is True
            and node.get("stock_status") == "instock"
        )
        price = node.get("price")
        return Product(
            id=str(node["id"]),
            title=node["name"],
            url=node.get("permalink") or "",
            price=Decimal(price) if price not in {None, ""} else Decimal(0),
            currency=currency,
            inventory=node.get("stock_quantity"),
            available=available and price not in {None, ""},
            categories=[c["name"] for c in node.get("categories", [])],
        )

    @staticmethod
    def _variant(parent: dict[str, Any], node: dict[str, Any], currency: str) -> Product:
        attributes = ", ".join(str(a.get("option", "")) for a in node.get("attributes", []))
        price = node.get("price")
        return Product(
            id=str(node["id"]),
            title=f"{parent['name']} ({attributes})",
            url=node.get("permalink") or parent.get("permalink") or "",
            price=Decimal(price) if price not in {None, ""} else Decimal(0),
            currency=currency,
            inventory=node.get("stock_quantity"),
            available=(
                parent.get("status") == "publish"
                and node.get("status") == "publish"
                and node.get("purchasable") is True
                and node.get("stock_status") == "instock"
                and price not in {None, ""}
            ),
            categories=[c["name"] for c in parent.get("categories", [])],
        )

    @staticmethod
    def _order(node: dict[str, Any]) -> Order:
        stamp = node.get("date_created_gmt")
        if not stamp:
            raise SourceError("WooCommerce order lacks a UTC creation timestamp")
        if not stamp.endswith(("Z", "+00:00")):
            stamp += "+00:00"
        status = node.get("status") or "unknown"
        if status in {"processing", "completed"}:
            status = "paid"
        refunds = sum(
            (abs(Decimal(str(r["total"]))) for r in node.get("refunds", [])), start=Decimal(0)
        )
        return Order(
            id=str(node["id"]),
            customer_id=(
                str(node["customer_id"]) if node.get("customer_id") else f"guest-order:{node['id']}"
            ),
            occurred_at=stamp,
            total=Decimal(node["total"]),
            currency=node["currency"],
            status=status,
            refunded=refunds,
            discount=Decimal(node.get("discount_total") or "0"),
            product_ids=list(
                dict.fromkeys(
                    str(item.get("variation_id") or item["product_id"])
                    for item in node.get("line_items", [])
                )
            ),
        )

    def close(self) -> None:
        self.http.close()
