"""Catalog product recommendations."""

from __future__ import annotations

import re
from decimal import Decimal

from whatsapp_agent_premium.data_models.collected_client_data import CollectedClientData


class VerifiedCatalogShoppingAssistant:
    """Rank real catalog matches and quote source values verbatim."""

    def recommend_catalog_products(
        self,
        snapshot: CollectedClientData,
        query: str,
        max_price: Decimal | None = None,
        currency: str | None = None,
    ) -> dict:
        terms = {word for word in re.findall(r"[a-z0-9]+", query.lower()) if len(word) > 2}
        matches = []
        for product in snapshot.products:
            if not product.available or currency and product.currency != currency:
                continue
            if max_price is not None and product.price > max_price:
                continue
            words = set(
                re.findall(r"[a-z0-9]+", f"{product.title} {product.category or ''}".lower())
            )
            score = len(terms & words)
            if score:
                matches.append((score, product))
        matches.sort(key=lambda item: (-item[0], item[1].id))
        products = [
            {
                "id": p.id,
                "title": p.title,
                "price": str(p.price),
                "currency": p.currency,
                "available": p.available,
                "url": p.url,
                "facts": p.facts,
            }
            for _, p in matches[:5]
        ]
        return {
            "products": products,
            "handoff": not bool(products),
            "answer": "Compare these verified catalog options."
            if products
            else "No matching available product was verified. Ask a person for help.",
            "source": "current tenant snapshot",
            "tenant_id": snapshot.tenant_id,
            "caveat": "Catalog matching is deterministic. Availability and price must be refreshed before a purchase or outbound campaign.",
        }

    def compare_verified_catalog_products(
        self, snapshot: CollectedClientData, product_ids: list[str]
    ) -> dict:
        selected = {p.id: p for p in snapshot.products if p.available}
        if (
            not product_ids
            or len(product_ids) > 5
            or any(pid not in selected for pid in product_ids)
        ):
            return {
                "products": [],
                "handoff": True,
                "reason": "Requested product unavailable or unknown",
            }
        return {
            "products": [
                selected[pid].model_dump(mode="json") for pid in dict.fromkeys(product_ids)
            ],
            "handoff": False,
            "caveat": "Only supplied product facts are compared; suitability is not guaranteed.",
        }
