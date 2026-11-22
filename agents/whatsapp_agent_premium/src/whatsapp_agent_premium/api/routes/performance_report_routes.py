"""Performance report routes."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends
from fastapi.responses import HTMLResponse, PlainTextResponse

from whatsapp_agent_premium.api.request_models import GeneratePerformanceReviewRequest
from whatsapp_agent_premium.data_models.application_exceptions import (
    MessagePolicyViolationError,
)
from whatsapp_agent_premium.data_models.performance_report_records import ClientPerformanceReport
from whatsapp_agent_premium.data_models.time_windows import get_current_utc_time
from whatsapp_agent_premium.scheduling.reporting_periods import CompletedReportingPeriodCalculator


class PerformanceReportApiRoutes:
    """Register only the performance report endpoints."""

    def __init__(self, application_factory, require_viewer_access, require_operator_access):
        factory = application_factory
        viewer = require_viewer_access
        operator = require_operator_access
        router = APIRouter()

        @router.post(
            "/tenants/{tenant_id}/scheduled-reviews/{cadence}", dependencies=[Depends(operator)]
        )
        def generate_completed_period_performance_report(
            tenant_id: str, cadence: Literal["daily", "weekly", "monthly"]
        ):
            now = get_current_utc_time()
            runtime = factory.build_client_automation_service(tenant_id)
            window = (
                CompletedReportingPeriodCalculator().calculate_previous_completed_reporting_period(
                    cadence, now, runtime.tenant.timezone
                )
            )
            return runtime.generate_client_performance_report(cadence, window, now)

        @router.post("/tenants/{tenant_id}/reviews", dependencies=[Depends(operator)])
        def generate_client_performance_report(
            tenant_id: str, body: GeneratePerformanceReviewRequest
        ):
            now = get_current_utc_time()
            if body.window.end > now:
                raise MessagePolicyViolationError("Report window cannot end in the future")
            return factory.build_client_automation_service(
                tenant_id
            ).generate_client_performance_report(body.cadence, body.window, now)

        @router.get("/tenants/{tenant_id}/reports", dependencies=[Depends(viewer)])
        def list_saved_client_performance_reports(tenant_id: str):
            return factory.repository.list_tenant_records(tenant_id, "report")

        @router.get("/tenants/{tenant_id}/reports/{report_id}", dependencies=[Depends(viewer)])
        def get_saved_client_performance_report(
            tenant_id: str, report_id: str, format: Literal["json", "markdown", "html"] = "json"
        ):
            from whatsapp_agent_premium.reporting.report_document_rendering import (
                PerformanceReportDocumentRenderer,
            )

            report = ClientPerformanceReport.model_validate(
                factory.repository.get_required_tenant_record(tenant_id, "report", report_id)
            )
            if format == "markdown":
                return PlainTextResponse(
                    PerformanceReportDocumentRenderer().render_performance_report_markdown(report)
                )
            if format == "html":
                return HTMLResponse(
                    PerformanceReportDocumentRenderer().render_performance_report_html(report)
                )
            return report

        @router.post(
            "/tenants/{tenant_id}/reports/{report_id}/deliver", dependencies=[Depends(operator)]
        )
        def deliver_saved_client_performance_report(tenant_id: str, report_id: str):
            return factory.build_client_automation_service(
                tenant_id
            ).deliver_saved_performance_report(report_id)

        self.router = router
