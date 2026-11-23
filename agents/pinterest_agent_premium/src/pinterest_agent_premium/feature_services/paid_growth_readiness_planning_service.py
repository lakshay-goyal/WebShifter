"""Optional advertising proposals do not call ad APIs or authorize spend."""

from decimal import Decimal, InvalidOperation


class PaidGrowthReadinessPlanningService:
    def create_paid_growth_proposal(self, configuration, snapshot) -> dict:
        missing = [
            name
            for name in ("ads_eligibility", "ads_permissions", "tracking_purchase_test")
            if not snapshot.setup_evidence.get(name)
        ]
        budget = None
        if configuration.approved_ad_budget is not None:
            try:
                budget = Decimal(configuration.approved_ad_budget)
            except InvalidOperation:
                raise ValueError("Ad budget must be a decimal amount") from None
            if not budget.is_finite() or budget <= 0 or not configuration.ad_currency:
                raise ValueError("Ad budget needs a positive amount and currency")
        return {
            "status": "proposal_only",
            "addon_requested": configuration.ads_enabled,
            "budget": str(budget) if budget else None,
            "currency": configuration.ad_currency,
            "missing_readiness_evidence": missing,
            "recommended_actions": [
                "Confirm market/account eligibility",
                "Review shopping/prospecting/retargeting campaign brief and exact budget",
                "Authorize in the merchant-owned ads manager",
            ],
            "spend_authorized": False,
            "limitation": "No advertising activation, budget mutation, audience export or automatic spend is implemented.",
        }
