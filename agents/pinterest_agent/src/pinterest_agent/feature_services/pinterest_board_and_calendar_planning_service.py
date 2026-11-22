from datetime import datetime, timedelta

from pinterest_agent.domain_models.merchant_catalog_models import (
    KeywordOpportunity,
    MerchantProfile,
    ProductRecord,
)
from pinterest_agent.domain_models.pinterest_launch_models import BoardPlan


class PinterestBoardAndCalendarPlanningService:
    def __init__(self, maximum_research_age_days: int):
        self.maximum_research_age_days = maximum_research_age_days

    def select_current_keyword_evidence(
        self, opportunities: list[KeywordOpportunity], now: datetime
    ) -> list[KeywordOpportunity]:
        if any(item.observed_at > now + timedelta(minutes=5) for item in opportunities):
            raise ValueError("Keyword research evidence is dated in the future")
        return [
            item
            for item in opportunities
            if now - item.observed_at <= timedelta(days=self.maximum_research_age_days)
        ]

    def prepare_board_plans(
        self,
        merchant: MerchantProfile,
        products: list[ProductRecord],
        opportunities: list[KeywordOpportunity],
    ) -> list[BoardPlan]:
        plans = []
        for category in sorted({product.category for product in products}):
            evidence = [item for item in opportunities if item.category == category]
            keywords = ", ".join(dict.fromkeys(item.keyword for item in evidence[:4]))
            plans.append(
                BoardPlan(
                    category=category,
                    title=category,
                    description=(
                        f"Explore {category} from {merchant.brand_name}. "
                        + (
                            f"Themes: {keywords}."
                            if keywords
                            else "Initial taxonomy theme; external demand is unmeasured."
                        )
                    ),
                    keyword_sources=list(dict.fromkeys(item.source_reference for item in evidence)),
                    existing_board_id=merchant.board_ids_by_category.get(category),
                )
            )
        return plans

    def prepare_seasonal_calendar(self, opportunities: list[KeywordOpportunity]) -> list[dict]:
        return [
            {
                "theme": item.keyword,
                "category": item.category,
                "season": item.season_label,
                "window_start": item.seasonal_start.isoformat() if item.seasonal_start else None,
                "window_end": item.seasonal_end.isoformat() if item.seasonal_end else None,
                "relative_interest": item.relative_interest,
                "source_reference": item.source_reference,
                "status": "proposed_merchant_review_required",
            }
            for item in opportunities
            if item.season_label
        ]
