"""New business capabilities run through factory registration without graph edits."""

import json
from pathlib import Path

import pytest

from pinterest_agent_premium.application_factories.pinterest_growth_application_factory import (
    PinterestGrowthApplicationFactory,
)


def test_registered_review_feature_receives_scoped_evidence_and_exports_result(configuration, now):
    calls = []

    class CategoryCoverageReviewFeature:
        def prepare_review_findings(self, snapshot, start, end, current_time):
            calls.append((snapshot.tenant_id, start, end, current_time))
            return {"categories": sorted({product.category for product in snapshot.products})}

    config = configuration.model_copy(update={"extra_review_feature_names": ("category_coverage",)})
    factory = PinterestGrowthApplicationFactory(config)
    factory.review_features.register_constructor(
        "category_coverage", lambda config: CategoryCoverageReviewFeature()
    )
    result = factory.build_growth_application().reviews.run_growth_review("weekly", now)
    expected = {"categories": ["home decor", "living room"]}
    assert result["report"]["additional_feature_results"]["category_coverage"] == expected
    assert calls[0][0] == configuration.tenant_id
    assert calls[0][3] == now
    exported = json.loads(Path(result["artifact_directory"], "growth-report.json").read_text())
    assert exported["additional_feature_results"]["category_coverage"] == expected


def test_unknown_or_duplicate_selected_features_fail_before_running(configuration):
    missing = configuration.model_copy(update={"extra_review_feature_names": ("unknown",)})
    with pytest.raises(ValueError, match="Unknown service provider"):
        PinterestGrowthApplicationFactory(missing).build_growth_application()
    duplicate = configuration.model_copy(update={"extra_review_feature_names": ("same", "same")})
    with pytest.raises(ValueError, match="must be unique"):
        PinterestGrowthApplicationFactory(duplicate).build_growth_application()
