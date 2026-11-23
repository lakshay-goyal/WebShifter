"""Offline performance review."""

from __future__ import annotations

from whatsapp_agent_premium.data_models.performance_report_records import (
    PerformanceAnalysis,
    PerformanceReview,
)


class OfflinePerformanceReviewGenerator:
    """Useful deterministic daily overview and a network-free development mode."""

    def generate_performance_review(
        self, analysis: PerformanceAnalysis, cadence: str
    ) -> PerformanceReview:
        """Interpret calculated performance and return reviewable recommendations without sending messages."""
        attempts = analysis.metrics.get("attempted", 0)
        if not attempts:
            summary = "No outbound attempts were observed in this period. Check source coverage before drawing conclusions."
        else:
            summary = (
                f"{cadence.title()} review: {attempts} outbound attempts, "
                f"{analysis.metrics.get('failed', 0)} observed failures and "
                f"{analysis.metrics.get('handoff_pending', 0)} pending handoffs."
            )
        return PerformanceReview(
            summary=summary,
            recommendations=analysis.recommendations,
            caveats=["Deterministic review; no OpenAI request was made.", *analysis.caveats],
        )
