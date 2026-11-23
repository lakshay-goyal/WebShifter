"""Bounded LangGraph review: collect → measure → plan → interpret → persist artifacts."""

from datetime import UTC, datetime, timedelta
from typing import TypedDict

from langgraph.graph import END, START, StateGraph


class GrowthReviewState(TypedDict, total=False):
    cadence: str
    now: datetime
    refresh_clock_after_collection: bool
    snapshot: object
    report: dict
    artifact_directory: str


class PinterestGrowthReviewWorkflow:
    def __init__(
        self,
        configuration,
        snapshot_source,
        metrics_calculator,
        catalog_validator,
        content_planner,
        recommendation_provider,
        draft_repository,
        report_writer,
        paid_growth_planner,
        landing_page_opportunity_service,
        additional_review_features,
    ):
        self._configuration = configuration
        self._source = snapshot_source
        self._metrics = metrics_calculator
        self._validator = catalog_validator
        self._planner = content_planner
        self._reasoner = recommendation_provider
        self._drafts = draft_repository
        self._reports = report_writer
        self._ads = paid_growth_planner
        self._landing_pages = landing_page_opportunity_service
        self._additional_features = additional_review_features
        graph = StateGraph(GrowthReviewState)
        graph.add_node("collect_merchant_evidence", self._collect_merchant_evidence)
        graph.add_node("calculate_verified_measurements", self._calculate_verified_measurements)
        graph.add_node("plan_content_and_creatives", self._plan_content_and_creatives)
        graph.add_node("recommend_growth_actions", self._recommend_growth_actions)
        graph.add_node("save_review_deliverables", self._save_review_deliverables)
        graph.add_edge(START, "collect_merchant_evidence")
        graph.add_edge("collect_merchant_evidence", "calculate_verified_measurements")
        graph.add_edge("calculate_verified_measurements", "plan_content_and_creatives")
        graph.add_edge("plan_content_and_creatives", "recommend_growth_actions")
        graph.add_edge("recommend_growth_actions", "save_review_deliverables")
        graph.add_edge("save_review_deliverables", END)
        self._graph = graph.compile()

    def run_growth_review(self, cadence: str, now: datetime | None = None) -> dict:
        refresh_clock = now is None
        now = now or datetime.now(UTC)
        if cadence not in {"daily", "weekly", "monthly"} or now.utcoffset() is None:
            raise ValueError("A supported cadence and timezone-aware now are required")
        return self._graph.invoke(
            {
                "cadence": cadence,
                "now": now.astimezone(UTC),
                "refresh_clock_after_collection": refresh_clock,
            }
        )

    def _collect_merchant_evidence(self, state):
        snapshot = self._source.collect_merchant_snapshot(self._configuration.tenant_id)
        if snapshot.tenant_id != self._configuration.tenant_id:
            raise ValueError("Workflow source returned another tenant")
        return {
            "snapshot": snapshot,
            "now": datetime.now(UTC) if state["refresh_clock_after_collection"] else state["now"],
        }

    def _calculate_verified_measurements(self, state):
        now = state["now"]
        end = now.replace(hour=0, minute=0, second=0, microsecond=0)
        if state["cadence"] == "monthly":
            end = end.replace(day=1)
            start = (end - timedelta(days=1)).replace(day=1)
        else:
            start = end - timedelta(days=1 if state["cadence"] == "daily" else 7)
        report = {
            "tenant_id": self._configuration.tenant_id,
            "cadence": state["cadence"],
            "period_start": start.isoformat(),
            "period_end": end.isoformat(),
            "source_collected_at": state["snapshot"].collected_at.isoformat(),
            "metrics": self._metrics.calculate_period_metrics(state["snapshot"], start, end),
            "catalog_findings": self._validator.inspect_catalog_quality(state["snapshot"], now),
            "landing_page_opportunities": self._landing_pages.identify_landing_page_review_opportunities(
                state["snapshot"], start, end
            ),
            "additional_feature_results": {
                name: feature.prepare_review_findings(state["snapshot"], start, end, now)
                for name, feature in self._additional_features.items()
            },
        }
        return {"report": report}

    def _plan_content_and_creatives(self, state):
        report = dict(state["report"])
        report["content_plan"] = self._planner.plan_board_and_seasonal_calendar(
            state["snapshot"], state["now"]
        )
        blocked_source = any(
            item["code"] == "stale_or_future_snapshot" for item in report["catalog_findings"]
        )
        drafts = (
            []
            if state["cadence"] == "daily" or blocked_source
            else self._planner.create_verified_product_pin_drafts(state["snapshot"], state["now"])
        )
        report["pin_drafts"] = [draft.model_dump(mode="json") for draft in drafts]
        report["paid_growth_proposal"] = self._ads.create_paid_growth_proposal(
            self._configuration, state["snapshot"]
        )
        return {"report": report}

    def _recommend_growth_actions(self, state):
        report = dict(state["report"])
        if state["cadence"] == "daily":
            report["growth_recommendations"] = {
                "status": "daily_deterministic_no_llm",
                "recommendations": [],
            }
        else:
            evidence = {
                "report_end": report["period_end"],
                "products": [
                    {"product_id": item.product_id, "title": item.title, "category": item.category}
                    for item in state["snapshot"].products[:100]
                ],
                "metrics": report["metrics"],
                "catalog_findings": report["catalog_findings"][:100],
                "keyword_evidence": report["content_plan"]["keyword_evidence"][:50],
                "landing_page_opportunities": report["landing_page_opportunities"][:50],
            }
            report["growth_recommendations"] = self._reasoner.recommend_growth_actions(
                self._configuration.tenant_id, evidence
            )
        return {"report": report}

    def _save_review_deliverables(self, state):
        from ..domain_models.pin_publication_models import PinContentDraft

        for data in state["report"]["pin_drafts"]:
            self._drafts.save_pin_draft(PinContentDraft.model_validate(data))
        directory = self._reports.write_growth_report(
            self._configuration.tenant_id, state["report"]
        )
        return {"artifact_directory": directory}
