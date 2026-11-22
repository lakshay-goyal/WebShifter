from datetime import datetime

from pinterest_agent.domain_models.merchant_catalog_models import CatalogSnapshot, MerchantProfile


class PinterestBaselineReportService:
    def calculate_setup_baseline(self, catalog, eligible_products, findings) -> dict:
        return {
            "catalog_products": len(catalog.products),
            "eligible_launch_products": len(eligible_products),
            "blocking_findings": sum(item.severity == "blocking" for item in findings),
            "impressions": None,
            "saves": None,
            "outbound_clicks": None,
            "attributed_orders": None,
            "attributed_revenue": None,
            "coverage": "No organic, advertising or order analytics supplied for setup baseline.",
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
