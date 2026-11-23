"""LangGraph nodes coordinate injected services; platform details stay in adapters."""

from __future__ import annotations

from datetime import datetime
from typing import TypedDict

from langgraph.graph import END, START, StateGraph

from .domain import Analysis, InsightBundle, Period, Snapshot
from .ports import (
    AnalysisService,
    ReasoningService,
    ReportPublisher,
    SnapshotRepository,
    SnapshotSource,
)


class ReviewState(TypedDict, total=False):
    tenant_id: str
    cadence: str
    period: Period
    history_start: datetime
    collected_until: datetime
    report_id: str
    snapshot: Snapshot
    analysis: Analysis
    insights: InsightBundle
    artifacts: dict[str, str]


class PremiumReviewGraph:
    def __init__(
        self,
        source: SnapshotSource,
        analyzer: AnalysisService,
        reasoner: ReasoningService,
        repository: SnapshotRepository,
        publisher: ReportPublisher,
    ):
        self.source = source
        self.analyzer = analyzer
        self.reasoner = reasoner
        self.repository = repository
        self.publisher = publisher
        graph = StateGraph(ReviewState)
        graph.add_node("collect", self.collect)
        graph.add_node("analyze", self.analyze)
        graph.add_node("reason", self.reason)
        graph.add_node("publish", self.publish)
        graph.add_edge(START, "collect")
        graph.add_edge("collect", "analyze")
        graph.add_edge("analyze", "reason")
        graph.add_edge("reason", "publish")
        graph.add_edge("publish", END)
        self.compiled = graph.compile()

    def collect(self, state: ReviewState) -> dict:
        snapshot = self.source.collect(
            state["tenant_id"], state["history_start"], state["collected_until"]
        )
        if snapshot.tenant_id != state["tenant_id"]:
            raise ValueError("source returned a different tenant")
        snapshot = self.repository.save_snapshot(snapshot)
        return {"snapshot": self.repository.enrich_snapshot(snapshot)}

    def analyze(self, state: ReviewState) -> dict:
        return {"analysis": self.analyzer.analyze(state["snapshot"], state["period"])}

    def reason(self, state: ReviewState) -> dict:
        if state["cadence"] == "daily":
            return {
                "insights": InsightBundle(
                    summary=f"Daily diagnostic: {len(state['analysis'].findings)} findings. "
                    "See computed metrics and source coverage.",
                    next_actions=[finding.detail for finding in state["analysis"].findings],
                    limitations=["Daily checks use deterministic calculations; no AI was called."],
                    model="deterministic",
                )
            }
        metrics = state["analysis"].metrics
        if not any(metrics.get(key) for key in ("sent", "orders", "workflow_failed")):
            return {
                "insights": InsightBundle(
                    summary="No measurable new sending, orders or workflow failures in this period. "
                    "AI interpretation was skipped to conserve the tenant allowance.",
                    next_actions=[finding.detail for finding in state["analysis"].findings],
                    limitations=state["analysis"].limitations,
                    model="deterministic-no-new-data",
                )
            }
        return {"insights": self.reasoner.review(state["analysis"], state["snapshot"])}

    def publish(self, state: ReviewState) -> dict:
        artifacts = self.publisher.publish(state["report_id"], state["analysis"], state["insights"])
        payload = {
            "id": state["report_id"],
            "cadence": state["cadence"],
            "analysis": state["analysis"].model_dump(mode="json"),
            "insights": state["insights"].model_dump(mode="json"),
            "artifacts": artifacts,
        }
        self.repository.put(state["tenant_id"], "report", state["report_id"], payload)
        return {"artifacts": artifacts}

    def run(self, state: ReviewState) -> ReviewState:
        return self.compiled.invoke(state)
