"""Read canonical catalog snapshots or explicitly normalized commerce exports."""

import json
from pathlib import Path

from pinterest_agent.domain_models.merchant_catalog_models import CatalogSnapshot, MerchantProfile


class CanonicalJsonMerchantCatalogReader:
    def __init__(self, catalog_path: Path):
        self.catalog_path = catalog_path

    def read_catalog_snapshot(self, merchant: MerchantProfile) -> CatalogSnapshot:
        if self.catalog_path.stat().st_size > 10_000_000:
            raise ValueError("Catalog export exceeds 10 MB")
        snapshot = CatalogSnapshot.model_validate_json(self.catalog_path.read_text())
        if snapshot.tenant_id != merchant.tenant_id:
            raise ValueError("Catalog belongs to another tenant")
        return snapshot


class CommerceExportMerchantCatalogReader:
    """Explicit Shopify/WooCommerce JSON export envelope; never infer consent or rights.

    Envelope: tenant_id, collected_at, products. Variants must be normalized to
    separate rows before export: ambiguous multi-variant prices are rejected.
    """

    def __init__(self, catalog_path: Path, platform: str):
        self.catalog_path = catalog_path
        self.platform = platform

    def read_catalog_snapshot(self, merchant: MerchantProfile) -> CatalogSnapshot:
        if self.catalog_path.stat().st_size > 10_000_000:
            raise ValueError("Catalog export exceeds 10 MB")
        data = json.loads(self.catalog_path.read_text())
        if data["tenant_id"] != merchant.tenant_id or merchant.store_platform != self.platform:
            raise ValueError("Export tenant or platform does not match the merchant")
        normalized = []
        for row in data["products"]:
            if row.get("variants"):
                raise ValueError("Export product variants as separate canonical product rows")
            if self.platform == "shopify":
                image = row.get("image") or {}
                normalized.append(
                    {
                        "product_id": str(row["id"]),
                        "title": row["title"],
                        "category": row.get("product_type") or "Uncategorized",
                        "product_url": row["online_store_url"],
                        "image_url": image.get("src"),
                        "price": row.get("price"),
                        "currency": row.get("currency"),
                        "in_stock": row.get("in_stock"),
                        "image_width": image.get("width"),
                        "image_height": image.get("height"),
                        "image_rights_confirmed": row.get("image_rights_confirmed", False),
                        "verified_facts": row.get("verified_facts", {}),
                    }
                )
            else:
                images = row.get("images") or [{}]
                categories = row.get("categories") or [{"name": "Uncategorized"}]
                stock = row.get("stock_status")
                normalized.append(
                    {
                        "product_id": str(row["id"]),
                        "title": row["name"],
                        "category": categories[0]["name"],
                        "product_url": row["permalink"],
                        "image_url": images[0].get("src"),
                        "price": row.get("price") or None,
                        "currency": row.get("currency"),
                        "in_stock": None if stock is None else stock == "instock",
                        "image_width": images[0].get("width"),
                        "image_height": images[0].get("height"),
                        "image_rights_confirmed": row.get("image_rights_confirmed", False),
                        "verified_facts": row.get("verified_facts", {}),
                    }
                )
        return CatalogSnapshot.model_validate(
            {
                "tenant_id": data["tenant_id"],
                "collected_at": data["collected_at"],
                "source": f"{self.platform}_merchant_export",
                "products": normalized,
            }
        )
