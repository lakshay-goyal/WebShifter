from datetime import timedelta
from pathlib import Path

import pytest

from pinterest_agent_premium.application_factories.pinterest_growth_application_factory import (
    PinterestGrowthApplicationFactory,
)
from pinterest_agent_premium.feature_services.creative_experiment_review_service import (
    CreativeExperimentPlan,
    CreativeExperimentReviewService,
)
from pinterest_agent_premium.infrastructure_adapters.openrouter_growth_recommendation_provider import (
    OpenRouterGrowthRecommendationProvider,
)


def test_offline_daily_weekly_monthly_graphs_export_portable_reports(configuration, now):
    app = PinterestGrowthApplicationFactory(configuration).build_growth_application()
    daily = app.reviews.run_growth_review("daily", now)
    assert daily["report"]["growth_recommendations"]["status"] == "daily_deterministic_no_llm"
    assert daily["report"]["pin_drafts"] == []
    weekly = app.reviews.run_growth_review("weekly", now)
    assert weekly["report"]["metrics"]["impressions"] == 1700
    assert len(weekly["report"]["pin_drafts"]) == 2
    assert Path(weekly["artifact_directory"], "growth-report.md").is_file()
    assert len(list(Path(weekly["artifact_directory"]).glob("*.svg"))) == 2
    monthly = app.reviews.run_growth_review("monthly", now)
    assert monthly["report"]["period_start"].startswith("2026-10-01")
    assert monthly["report"]["period_end"].startswith("2026-11-01")


def test_factory_custom_reasoner_requires_no_graph_changes(configuration, now):
    class CustomReasoner:
        def recommend_growth_actions(self, tenant_id, evidence):
            return {"status": "custom", "recommendations": []}

    factory = PinterestGrowthApplicationFactory(
        configuration.model_copy(update={"reasoning_provider": "custom"})
    )
    factory.reasoners.register_constructor("custom", lambda config, records: CustomReasoner())
    assert (
        factory.build_growth_application().reviews.run_growth_review("weekly", now)["report"][
            "growth_recommendations"
        ]["status"]
        == "custom"
    )


def test_daily_never_invokes_configured_model(configuration, now):
    class ExplodingReasoner:
        def recommend_growth_actions(self, tenant_id, evidence):
            pytest.fail("Daily checks must not call AI")

    factory = PinterestGrowthApplicationFactory(
        configuration.model_copy(update={"reasoning_provider": "test"})
    )
    factory.reasoners.register_constructor("test", lambda config, records: ExplodingReasoner())
    factory.build_growth_application().reviews.run_growth_review("daily", now)


class FakeStructuredModel:
    def __init__(self, result):
        self.result = result
        self.calls = 0

    def with_structured_output(self, schema, **options):
        self.schema = schema
        return self

    def invoke(self, messages):
        self.calls += 1
        return self.result


def test_openrouter_output_validated_and_budget_uses_call_month(configuration, repository, now):
    model = FakeStructuredModel(
        {
            "recommendations": [
                {
                    "action": "new_creative",
                    "product_ids": ["missing"],
                    "rationale": "Invented identity",
                }
            ]
        }
    )
    config = configuration.model_copy(update={"monthly_ai_call_limit": 1})
    reasoner = OpenRouterGrowthRecommendationProvider(config, repository, model, clock=lambda: now)
    evidence = {"report_end": "2020-01-01", "products": [{"product_id": "oak-table"}]}
    with pytest.raises(ValueError, match="unknown product"):
        reasoner.recommend_growth_actions("demo", evidence)
    evidence["report_end"] = "2021-02-01"
    with pytest.raises(ValueError, match="allowance exhausted"):
        reasoner.recommend_growth_actions("demo", evidence)
    assert model.calls == 1


def test_experiment_never_declares_winner_from_small_or_observational_samples(now):
    plan = CreativeExperimentPlan(
        experiment_id="test",
        tenant_id="demo",
        control_draft_id="a",
        variant_draft_id="b",
        starts_at=now - timedelta(days=14),
        ends_at=now - timedelta(days=1),
    )
    result = CreativeExperimentReviewService().review_experiment_observations(
        plan,
        now,
        {
            "a": {"impressions": 10, "outbound_clicks": 2},
            "b": {"impressions": 12, "outbound_clicks": 3},
        },
    )
    assert result["winner"] is None
    assert result["minimum_sample_reached"] is False


def test_malicious_custom_source_is_rejected_before_reasoning(configuration, snapshot, now):
    class WrongTenantSource:
        def collect_merchant_snapshot(self, tenant_id):
            return snapshot.model_copy(update={"tenant_id": "other"})

    factory = PinterestGrowthApplicationFactory(
        configuration.model_copy(update={"source_provider": "wrong_tenant"})
    )
    factory.sources.register_constructor("wrong_tenant", lambda config: WrongTenantSource())
    with pytest.raises(ValueError, match="another tenant"):
        factory.build_growth_application().reviews.run_growth_review("weekly", now)


def test_custom_draft_identifiers_cannot_escape_report_directory(draft):
    from pydantic import ValidationError

    from pinterest_agent_premium.domain_models.pin_publication_models import PinContentDraft

    data = draft.model_dump()
    data["draft_id"] = "../../escape"
    with pytest.raises(ValidationError):
        PinContentDraft.model_validate(data)


def test_ai_monthly_allowance_is_atomic_across_workers(repository):
    from concurrent.futures import ThreadPoolExecutor

    def reserve(_):
        try:
            repository.reserve_ai_call("demo", "2026-11", 3)
            return True
        except ValueError:
            return False

    with ThreadPoolExecutor(max_workers=8) as pool:
        outcomes = list(pool.map(reserve, range(8)))
    assert sum(outcomes) == 3


def test_live_review_checks_freshness_after_collecting_native_feed(configuration, snapshot):
    from datetime import UTC, datetime

    class CurrentNativeSource:
        def collect_merchant_snapshot(self, tenant_id):
            collected_at = datetime.now(UTC)
            return snapshot.model_copy(
                update={
                    "collected_at": collected_at,
                    "products": tuple(
                        product.model_copy(update={"landing_page_verified_at": collected_at})
                        for product in snapshot.products
                    ),
                }
            )

    factory = PinterestGrowthApplicationFactory(
        configuration.model_copy(update={"source_provider": "current_native"})
    )
    factory.sources.register_constructor("current_native", lambda config: CurrentNativeSource())
    report = factory.build_growth_application().reviews.run_growth_review("weekly")["report"]
    assert not any(
        item["code"] == "stale_or_future_snapshot" for item in report["catalog_findings"]
    )
    assert len(report["pin_drafts"]) == 2
