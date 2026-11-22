"""Scheduled performance review."""

from __future__ import annotations

import hashlib
from datetime import datetime, timedelta
from typing import TypedDict
from zoneinfo import ZoneInfo

from langgraph.graph import END, START, StateGraph

from whatsapp_agent_premium.application.settings_models import ClientTenantSettings
from whatsapp_agent_premium.data_models.application_exceptions import OperationConflictError
from whatsapp_agent_premium.data_models.collected_client_data import CollectedClientData
from whatsapp_agent_premium.data_models.performance_report_records import (
    ClientPerformanceReport,
    PerformanceAnalysis,
    PerformanceReview,
)
from whatsapp_agent_premium.data_models.service_interfaces import (
    ClientDataSource,
    PerformanceMetricsCalculator,
    PerformanceReviewGenerator,
)
from whatsapp_agent_premium.data_models.time_windows import TimeWindow
from whatsapp_agent_premium.observability.audit_logging_and_tracing import (
    AuditLoggingAndTracingService,
)
from whatsapp_agent_premium.persistence.tenant_repository_contract import TenantRecordRepository
from whatsapp_agent_premium.reporting.report_file_publishing import PerformanceReportFilePublisher


class PerformanceReviewWorkflowState(TypedDict, total=False):
    report_id: str
    cadence: str
    now: datetime
    window: TimeWindow
    snapshot: CollectedClientData
    analysis: PerformanceAnalysis
    review: PerformanceReview
    report: ClientPerformanceReport


class ScheduledPerformanceReviewWorkflow:
    def __init__(
        self,
        tenant: ClientTenantSettings,
        source: ClientDataSource,
        analyzer: PerformanceMetricsCalculator,
        reasoner: PerformanceReviewGenerator,
        repository: TenantRecordRepository,
        publisher: PerformanceReportFilePublisher,
        telemetry: AuditLoggingAndTracingService,
    ):
        self.tenant, self.source, self.analyzer, self.reasoner = tenant, source, analyzer, reasoner
        self.repository, self.publisher, self.telemetry = repository, publisher, telemetry
        builder = StateGraph(PerformanceReviewWorkflowState)
        builder.add_node("collect", self.collect_client_data)
        builder.add_node("calculate", self.calculate_report_metrics_and_budget_alerts)
        builder.add_node("review", self.generate_performance_review)
        builder.add_node("publish", self.save_and_publish_performance_report)
        builder.add_edge(START, "collect")
        builder.add_edge("collect", "calculate")
        builder.add_edge("calculate", "review")
        builder.add_edge("review", "publish")
        builder.add_edge("publish", END)
        self.graph = builder.compile()

    def collect_client_data(self, state):
        # Retain sufficient observed history for RFM while calculating report
        # metrics over the requested half-open reporting window.
        """Collect the requested report evidence plus bounded history for customer segmentation."""
        history = TimeWindow(
            start=min(state["window"].start, state["now"] - timedelta(days=365)),
            end=state["window"].end,
        )
        return {"snapshot": self.source.collect_client_data(self.tenant.id, history)}

    def calculate_report_metrics_and_budget_alerts(self, state):
        """Calculate observed performance, unresolved outbox exceptions and reserved-budget alerts."""
        analysis = self.analyzer.calculate_performance_metrics(state["snapshot"], state["window"])
        outbox = self.repository.list_tenant_records(self.tenant.id, "outbox")
        unresolved = sum(i["status"] in {"uncertain", "rejected", "blocked"} for i in outbox)
        analysis.metrics["managed_outbox_exceptions"] = unresolved
        if unresolved:
            analysis.alerts.append(f"{unresolved} managed messages need operator review")
        _weekly, _daily, spent = self.repository.get_message_frequency_and_reserved_spend(
            self.tenant.id, "", state["now"].astimezone(ZoneInfo(self.tenant.timezone))
        )
        budget = self.tenant.policy.monthly_budget
        analysis.metrics["premium_reserved_cost"] = str(spent)
        analysis.metrics["premium_budget_remaining"] = str(max(0, budget - spent))
        analysis.metrics["premium_budget_utilization"] = float(spent / budget) if budget else None
        analysis.metrics["premium_budget_currency"] = self.tenant.policy.currency
        if budget and float(spent / budget) >= 0.8:
            analysis.alerts.append(
                "Premium reserved messaging spend has reached 80% of the configured monthly budget"
            )
        return {"analysis": analysis}

    def generate_performance_review(self, state):
        """Choose deterministic or optional model review based on cadence, activity and AI allowance."""
        analysis = state["analysis"]
        snapshot = state["snapshot"]
        window = state["window"]
        active = any(
            window.contains_timestamp(item.occurred_at)
            for item in [*snapshot.messages, *snapshot.interactions, *snapshot.events]
        ) or any(window.contains_timestamp(order.created_at) for order in snapshot.orders)
        if state["cadence"] == "daily" or not active:
            review = PerformanceReview(
                summary=(
                    "Daily health check completed. "
                    if state["cadence"] == "daily"
                    else "No observed activity in supplied history. "
                )
                + f"{len(analysis.alerts)} alerts; {len(analysis.caveats)} data caveats.",
                recommendations=analysis.recommendations,
                caveats=analysis.caveats,
            )
        elif self.tenant.reasoner == "openai" and not self.repository.reserve_monthly_ai_request(
            self.tenant.id, state["now"], self.tenant.monthly_ai_calls
        ):
            review = PerformanceReview(
                summary="AI allowance reached; deterministic review retained.",
                recommendations=analysis.recommendations,
                caveats=["Monthly AI call allowance reached"],
            )
        else:
            review = self.reasoner.generate_performance_review(analysis, state["cadence"])
            usage = getattr(self.reasoner, "last_usage", {})
            if usage:
                self.repository.save_tenant_record(
                    self.tenant.id,
                    "ai_call",
                    state["report_id"],
                    {
                        "id": state["report_id"],
                        "at": state["now"].isoformat(),
                        "usage": {
                            key: value
                            for key, value in usage.items()
                            if key in {"input_tokens", "output_tokens", "total_tokens"}
                            and isinstance(value, int)
                        },
                    },
                )
        return {"review": review}

    def save_and_publish_performance_report(self, state):
        """Save the completed report and publish its local document formats."""
        report = ClientPerformanceReport(
            id=state["report_id"],
            tenant_id=self.tenant.id,
            cadence=state["cadence"],
            window=state["window"],
            generated_at=state["now"],
            analysis=state["analysis"],
            review=state["review"],
            source_warnings=state["snapshot"].warnings,
        )
        self.repository.save_tenant_record(
            self.tenant.id, "report", report.id, report.model_dump(mode="json")
        )
        self.publisher.publish_performance_report_files(report)
        return {"report": report}

    def run_scheduled_performance_review(
        self, cadence: str, window: TimeWindow, now: datetime
    ) -> ClientPerformanceReport:
        """Deduplicate the reporting window, execute the LangGraph stages and persist the job outcome."""
        if cadence not in {"daily", "weekly", "monthly"}:
            raise ValueError("Unsupported review cadence")
        signature = (
            f"{self.tenant.id}:{cadence}:{window.start.isoformat()}:{window.end.isoformat()}"
        )
        report_id = hashlib.sha256(signature.encode()).hexdigest()[:24]
        previous = self.repository.get_optional_tenant_record(self.tenant.id, "report", report_id)
        if previous:
            report = ClientPerformanceReport.model_validate(previous)
            self.publisher.publish_performance_report_files(report)
            return report
        if not self.repository.claim_scheduled_job(self.tenant.id, report_id):
            raise OperationConflictError(
                "Review already running; inspect job before explicit recovery"
            )
        try:
            with self.telemetry.trace_operation(
                self.tenant.id, "review", run_id=report_id, cadence=cadence
            ):
                result = self.graph.invoke(
                    {"report_id": report_id, "cadence": cadence, "window": window, "now": now}
                )
            self.repository.record_scheduled_job_outcome(self.tenant.id, report_id, "completed")
            self.telemetry.record_audit_event(
                self.tenant.id, "review.completed", run_id=report_id, cadence=cadence
            )
            return result["report"]
        except Exception:
            self.repository.record_scheduled_job_outcome(self.tenant.id, report_id, "failed")
            self.telemetry.record_audit_event(
                self.tenant.id, "review.failed", run_id=report_id, status="failed"
            )
            raise
