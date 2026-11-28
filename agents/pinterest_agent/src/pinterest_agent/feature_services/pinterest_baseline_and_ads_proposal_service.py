from datetime import datetime

from pinterest_agent.domain_models.merchant_catalog_models import CatalogSnapshot, MerchantProfile


class PinterestBaselineReportService:
    """Setup baseline. Organic metrics come from the stored nightly Pin analytics pull.

    Without stored analytics they stay None (unknown), never zero. Attributed orders and
    revenue remain None: Pinterest organic analytics do not prove store sales.
    """

    def __init__(self, analytics_repository=None):
        self.analytics_repository = analytics_repository

    def calculate_setup_baseline(self, catalog, eligible_products, findings) -> dict:
        measured = (
            self.analytics_repository.read_analytics_summary(catalog.tenant_id)
            if self.analytics_repository is not None
            else {"coverage": "none"}
        )
        has_measurements = measured.get("coverage") not in (None, "none")
        return {
            "catalog_products": len(catalog.products),
            "eligible_launch_products": len(eligible_products),
            "blocking_findings": sum(item.severity == "blocking" for item in findings),
            "impressions": measured.get("impressions") if has_measurements else None,
            "saves": measured.get("saves") if has_measurements else None,
            "outbound_clicks": measured.get("outbound_clicks") if has_measurements else None,
            "measurement_period": (
                {"start": measured.get("first_date"), "end": measured.get("last_date")}
                if has_measurements
                else None
            ),
            "attributed_orders": None,
            "attributed_revenue": None,
            "coverage": (
                "Organic Pin impressions, saves and outbound clicks from the Pinterest API "
                "for Pins published by this service."
                if has_measurements
                else "No organic, advertising or order analytics supplied for setup baseline."
            ),
            "measurement_notes": [
                "Missing historical coverage remains unknown, not zero.",
                "UTM links describe acquisition; they do not themselves prove a sale.",
                "Do not add Pinterest, GA4 and store attributed sales together.",
                "Source photography is the API media; SVG is an editable design deliverable.",
            ],
        }


class OptionalPinterestAdsSetupProposalFeature:
    def prepare_deliverable(
        self, merchant: MerchantProfile, catalog: CatalogSnapshot, now: datetime
    ) -> dict:
        return {
            "status": "proposal_only_not_activated",
            "merchant_market": merchant.market,
            "eligible_account": None,
            "approved_budget": None,
            "required_before_activation": [
                "Verify account/market eligibility, ad permissions and merchant policy.",
                "Merchant supplies ad account ID, exact campaign plan, budget, currency and dates.",
                "Review approved Pins, attribution windows, tracking/consent and landing pages.",
                "Approve spending separately in the ad platform; this repository never spends.",
            ],
            "suggested_test": "Small scoped shopping/organic creative promotion if eligible.",
            "inventory_products_observed": len(catalog.products),
            "prepared_at": now.isoformat(),
        }
