from datetime import datetime, timedelta
from urllib.parse import urlsplit

from pinterest_agent.domain_models.merchant_catalog_models import CatalogSnapshot, MerchantProfile
from pinterest_agent.domain_models.pinterest_launch_models import QualityFinding


class CatalogQualityValidationService:
    # Platform CDNs that serve the merchant's own uploaded product media.
    PLATFORM_IMAGE_HOSTS = {"shopify": ("cdn.shopify.com",)}

    def __init__(self, maximum_age_hours: int):
        self.maximum_age_hours = maximum_age_hours

    @classmethod
    def approved_image_hosts(cls, merchant: MerchantProfile) -> set[str]:
        return {
            urlsplit(merchant.storefront_url).hostname,
            *merchant.image_hosts,
            *cls.PLATFORM_IMAGE_HOSTS.get(merchant.store_platform, ()),
        }

    def inspect_catalog(
        self, merchant: MerchantProfile, catalog: CatalogSnapshot, now: datetime
    ) -> list[QualityFinding]:
        if catalog.tenant_id != merchant.tenant_id:
            raise ValueError("Catalog belongs to another tenant")
        findings = []
        if catalog.collected_at > now + timedelta(minutes=5):
            raise ValueError("Catalog collection time is in the future")
        if now - catalog.collected_at > timedelta(hours=self.maximum_age_hours):
            findings.append(
                QualityFinding(
                    code="stale_catalog",
                    severity="blocking",
                    message="Catalog is stale; export current facts before drafting or publishing.",
                )
            )
        store_host = urlsplit(merchant.storefront_url).hostname
        image_hosts = self.approved_image_hosts(merchant)
        for product in catalog.products:
            issues = []
            if urlsplit(product.product_url).hostname != store_host:
                issues.append(
                    ("foreign_destination", "Destination host is not this merchant's store")
                )
            if not product.image_url:
                issues.append(("missing_image", "A product image is required"))
            elif urlsplit(product.image_url).hostname not in image_hosts:
                issues.append(("foreign_image", "Image host is not merchant-approved"))
            if not product.image_rights_confirmed:
                issues.append(("unknown_image_rights", "Merchant image rights are unconfirmed"))
            if product.in_stock is not True:
                issues.append(
                    ("unavailable_stock", "Stock is missing or the product is out of stock")
                )
            if product.price is None or product.currency is None:
                issues.append(("missing_price", "Verified price and currency are required"))
            if not product.image_width or not product.image_height:
                issues.append(("unknown_dimensions", "Source image dimensions need verification"))
            elif min(product.image_width, product.image_height) < 500:
                issues.append(
                    ("small_image", "Source image is below the 500-pixel quality threshold")
                )
            findings.extend(
                QualityFinding(
                    code=code, severity="blocking", message=message, product_id=product.product_id
                )
                for code, message in issues
            )
        findings.append(
            QualityFinding(
                code="url_reachability_unverified",
                severity="warning",
                message="Hosts validated; live link reachability and checkout need operator tests.",
            )
        )
        return findings

    def select_eligible_products(self, catalog, findings):
        if any(item.severity == "blocking" and item.product_id is None for item in findings):
            return []
        blocked = {item.product_id for item in findings if item.severity == "blocking"}
        return [product for product in catalog.products if product.product_id not in blocked]
