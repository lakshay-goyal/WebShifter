from datetime import timedelta
from decimal import Decimal

import pytest
from pydantic import ValidationError

from pinterest_agent_premium.domain_models.marketing_evidence_models import (
    PinPerformanceEvidence,
    ProductCatalogRecord,
)
from pinterest_agent_premium.feature_services.pinterest_performance_metrics_calculator import (
    PinterestPerformanceMetricsCalculator,
)


def test_metrics_use_daily_deltas_and_do_not_double_count_attribution(snapshot, now):
    copy = snapshot.model_dump()
    duplicate = snapshot.orders[0]
    copy["orders"] = [
        duplicate,
        duplicate,
        duplicate.model_copy(update={"attribution_source": "pinterest"}),
        duplicate.model_copy(
            update={"order_id": "usd", "revenue": Decimal("9.00"), "currency": "USD"}
        ),
    ]
    updated = type(snapshot).model_validate(copy)
    result = PinterestPerformanceMetricsCalculator().calculate_period_metrics(
        updated, now.replace(hour=0) - timedelta(days=1), now.replace(hour=0)
    )
    assert result["impressions"] == 1700
    assert result["outbound_click_rate"] == 68 / 1700
    assert result["attributed_orders"] == 2
    assert result["observed_revenue_by_currency"] == {"INR": "7999.00", "USD": "9.00"}


def test_half_open_window_and_unknown_coverage(snapshot, now):
    start = now.replace(hour=0)
    result = PinterestPerformanceMetricsCalculator().calculate_period_metrics(
        snapshot, start, start + timedelta(days=1)
    )
    assert result["impressions"] is None
    missing = snapshot.model_copy(update={"orders_coverage_complete": False})
    result = PinterestPerformanceMetricsCalculator().calculate_period_metrics(
        missing, start - timedelta(days=1), start
    )
    assert result["attributed_orders"] is None
    assert result["observed_attributed_orders"] == 1


def test_duplicate_performance_bucket_with_different_identity_is_rejected(snapshot, now):
    duplicate = snapshot.performance[0].model_copy(update={"record_id": "different-import"})
    changed = snapshot.model_copy(update={"performance": (*snapshot.performance, duplicate)})
    with pytest.raises(ValueError, match="Overlapping"):
        PinterestPerformanceMetricsCalculator().calculate_period_metrics(
            changed, now - timedelta(days=2), now
        )


def test_conflicting_order_duplicate_is_rejected(snapshot, now):
    duplicate = snapshot.orders[0].model_copy(update={"revenue": Decimal(1)})
    changed = snapshot.model_copy(update={"orders": (*snapshot.orders, duplicate)})
    with pytest.raises(ValueError, match="Conflicting"):
        PinterestPerformanceMetricsCalculator().calculate_period_metrics(
            changed, now - timedelta(days=2), now
        )


def test_non_daily_or_cumulative_measurements_are_rejected(snapshot, now):
    data = snapshot.performance[0].model_dump()
    data["observed_at"] = now
    with pytest.raises(ValidationError, match="daily deltas"):
        PinPerformanceEvidence.model_validate(data)
    data["observed_at"] = now.replace(hour=0)
    data["measurement_kind"] = "lifetime"
    with pytest.raises(ValidationError):
        PinPerformanceEvidence.model_validate(data)


@pytest.mark.parametrize(
    "url",
    [
        "http://store.example.com/x",
        "https://127.0.0.1/x",
        "https://service.local/x",
        "https://store.example.com:8443/x",
        "https://user:pass@store.example.com/x",
    ],
)
def test_catalog_urls_reject_private_or_credentialed_destinations(snapshot, url):
    data = snapshot.products[0].model_dump()
    data["product_url"] = url
    with pytest.raises(ValidationError):
        ProductCatalogRecord.model_validate(data)


def test_unknown_native_stock_is_blocked_without_becoming_zero(configuration, snapshot, now):
    from pinterest_agent_premium.feature_services.catalog_quality_validation_service import (
        CatalogQualityValidationService,
    )

    product = snapshot.products[0].model_copy(update={"stock_quantity": None})
    assert "stock_quantity_unknown" in CatalogQualityValidationService(
        configuration
    ).inspect_product_quality(product, now)
    assert product.stock_quantity is None


def test_live_catalog_refresh_does_not_refresh_undated_keyword_research(
    configuration, snapshot, now
):
    from pinterest_agent_premium.feature_services.catalog_quality_validation_service import (
        CatalogQualityValidationService,
    )
    from pinterest_agent_premium.feature_services.pinterest_content_planning_service import (
        PinterestContentPlanningService,
    )

    keywords = tuple(item.model_copy(update={"observed_at": None}) for item in snapshot.keywords)
    current = snapshot.model_copy(update={"collected_at": now, "keywords": keywords})
    plan = PinterestContentPlanningService(
        configuration, CatalogQualityValidationService(configuration)
    ).plan_board_and_seasonal_calendar(current, now)
    assert plan["keyword_evidence"][0]["freshness"] == "unknown"
    assert all(row["theme"] != keywords[0].keyword for row in plan["calendar"])
