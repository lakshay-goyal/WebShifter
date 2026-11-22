"""Performance report records."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import AwareDatetime, Field

from whatsapp_agent_premium.data_models.time_windows import TimeWindow, get_current_utc_time
from whatsapp_agent_premium.data_models.validated_model_base import ValidatedDataModel


class PerformanceImprovementRecommendation(ValidatedDataModel):
    """A reviewable improvement proposal with evidence, owner and a measurable success rule."""

    title: str
    evidence: list[str] = Field(default_factory=list)
    action: str
    metric: str
    success_rule: str
    owner: str = "operator"
    requires_approval: bool = True


class PerformanceAnalysis(ValidatedDataModel):
    """Calculated metrics, customer segments, alerts and explicit data limitations."""

    metrics: dict[str, Any] = Field(default_factory=dict)
    segments: dict[str, list[str]] = Field(default_factory=dict)
    alerts: list[str] = Field(default_factory=list)
    caveats: list[str] = Field(default_factory=list)
    recommendations: list[PerformanceImprovementRecommendation] = Field(default_factory=list)


class PerformanceReview(ValidatedDataModel):
    """A written interpretation of calculated metrics with approval-gated recommendations."""

    summary: str
    recommendations: list[PerformanceImprovementRecommendation] = Field(default_factory=list)
    caveats: list[str] = Field(default_factory=list)


class ClientPerformanceReport(ValidatedDataModel):
    """The saved daily, weekly or monthly analysis and review for one client and time window."""

    id: str
    tenant_id: str
    cadence: Literal["daily", "weekly", "monthly"]
    window: TimeWindow
    generated_at: AwareDatetime = Field(default_factory=get_current_utc_time)
    analysis: PerformanceAnalysis
    review: PerformanceReview
    source_warnings: list[str] = Field(default_factory=list)
