"""Check supplied evidence deterministically; never claim a URL was fetched."""

from datetime import datetime
from urllib.parse import urlparse

from ..domain_models.growth_configuration_models import PinterestGrowthConfiguration
from ..domain_models.marketing_evidence_models import (
    MerchantMarketingSnapshot,
    ProductCatalogRecord,
)


class CatalogQualityValidationService:
    def __init__(self, configuration: PinterestGrowthConfiguration):
        self._configuration = configuration

    def inspect_catalog_quality(
        self, snapshot: MerchantMarketingSnapshot, now: datetime
    ) -> list[dict]:
        findings = []
        age = (now - snapshot.collected_at).total_seconds() / 3600
        if age < 0 or age > self._configuration.maximum_snapshot_age_hours:
            findings.append({"code": "stale_or_future_snapshot", "severity": "blocking"})
        for product in snapshot.products:
            for issue in self.inspect_product_quality(product, now):
                findings.append(
                    {"product_id": product.product_id, "code": issue, "severity": "blocking"}
                )
        for name in (
            "business_account",
            "website_claim",
            "native_catalog_sync",
            "tracking_purchase_test",
            "shopping_eligibility",
        ):
            if not snapshot.setup_evidence.get(name):
                findings.append(
                    {
                        "code": name,
                        "severity": "pending",
                        "detail": "Merchant evidence required; not installed by this agent",
                    }
                )
        return findings

    def inspect_product_quality(self, product: ProductCatalogRecord, now: datetime) -> list[str]:
        issues = []
        if product.stock_quantity is None:
            issues.append("stock_quantity_unknown")
        elif product.stock_quantity <= 0:
            issues.append("out_of_stock")
        if not product.image_rights_verified:
            issues.append("unverified_image_rights")
        if urlparse(product.product_url).hostname not in self._configuration.allowed_product_hosts:
            issues.append("unapproved_destination_host")
        if urlparse(product.image_url).hostname not in self._configuration.allowed_image_hosts:
            issues.append("unapproved_image_host")
        verified_at = product.landing_page_verified_at
        if (
            verified_at is None
            or not 0
            <= (now - verified_at).total_seconds() / 3600
            <= self._configuration.maximum_landing_page_evidence_age_hours
        ):
            issues.append("landing_page_evidence_missing_or_stale")
        if product.image_width is None or product.image_height is None:
            issues.append("image_dimensions_unknown")
        elif product.image_width < 600 or product.image_height < 900:
            issues.append("image_resolution_too_small")
        return issues
