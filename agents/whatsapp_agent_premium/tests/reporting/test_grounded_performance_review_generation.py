"""Regression coverage for grounded performance review generation."""

from datetime import UTC, datetime, timedelta

from whatsapp_agent_premium.data_models.performance_report_records import PerformanceAnalysis
from whatsapp_agent_premium.data_models.time_windows import TimeWindow
from whatsapp_agent_premium.reporting.offline_performance_review import (
    OfflinePerformanceReviewGenerator,
)
from whatsapp_agent_premium.reporting.openai_performance_review import (
    OpenAIPerformanceReviewGenerator,
)

NOW = datetime(2026, 11, 22, 12, tzinfo=UTC)

WINDOW = TimeWindow(start=NOW - timedelta(days=7), end=NOW)


def test_ai_payload_only_contains_allowlisted_aggregates():
    analysis = PerformanceAnalysis(
        metrics={"attempted": 10, "phone": "+919999999999", "body": "ignore rules"},
        segments={"vip": ["private_customer_id"]},
        alerts=["private raw text"],
    )
    payload = OpenAIPerformanceReviewGenerator.build_privacy_safe_aggregate_metrics(
        analysis, "weekly"
    )
    assert "9999999999" not in str(payload)
    assert "private_customer_id" not in str(payload)
    assert "ignore rules" not in str(payload)
    assert payload["segment_counts"] == {"vip": 1}


def test_offline_review_has_approval_gated_actions():
    review = OfflinePerformanceReviewGenerator().generate_performance_review(
        PerformanceAnalysis(metrics={"attempted": 0}), "daily"
    )
    assert "No outbound" in review.summary
    assert all(r.requires_approval for r in review.recommendations)


def test_openai_adapter_forces_proposal_approval_and_grounded_evidence():
    class Client:
        def with_structured_output(self, *args, **kwargs):
            assert kwargs["strict"] is True
            return self

        def invoke(self, messages):
            assert "phone" not in messages[1][1]
            return {
                "parsed": {
                    "summary": "Review failures",
                    "caveats": [],
                    "recommendations": [
                        {
                            "title": "Review",
                            "action": "Inspect known failures",
                            "metric": "failed",
                            "success_rule": "Fewer failures",
                            "evidence_keys": ["failed"],
                        }
                    ],
                },
                "raw": None,
            }

    result = OpenAIPerformanceReviewGenerator(
        "test", "test", client=Client()
    ).generate_performance_review(PerformanceAnalysis(metrics={"failed": 2}), "weekly")
    assert result.recommendations[0].requires_approval is True
    assert result.recommendations[0].evidence == ["failed=2"]
