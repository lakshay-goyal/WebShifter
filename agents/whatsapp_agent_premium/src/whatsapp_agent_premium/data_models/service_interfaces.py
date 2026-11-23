"""Service interfaces."""

from __future__ import annotations

from typing import Protocol

from whatsapp_agent_premium.data_models.collected_client_data import CollectedClientData
from whatsapp_agent_premium.data_models.marketing_campaign_records import (
    WhatsAppMessageSubmission,
    WhatsAppMessageTemplate,
    WhatsAppSubmissionResult,
)
from whatsapp_agent_premium.data_models.performance_report_records import (
    ClientPerformanceReport,
    PerformanceAnalysis,
    PerformanceReview,
)
from whatsapp_agent_premium.data_models.time_windows import TimeWindow


class ClientDataSource(Protocol):
    def collect_client_data(self, tenant_id: str, window: TimeWindow) -> CollectedClientData: ...


class PerformanceMetricsCalculator(Protocol):
    def calculate_performance_metrics(
        self, snapshot: CollectedClientData, window: TimeWindow
    ) -> PerformanceAnalysis: ...


class PerformanceReviewGenerator(Protocol):
    def generate_performance_review(
        self, analysis: PerformanceAnalysis, cadence: str
    ) -> PerformanceReview: ...


class WhatsAppDeliveryClient(Protocol):
    def submit_whatsapp_message(
        self, request: WhatsAppMessageSubmission
    ) -> WhatsAppSubmissionResult: ...
    def get_current_template_approval(
        self, name: str, language: str
    ) -> WhatsAppMessageTemplate: ...


class PerformanceReportDeliveryClient(Protocol):
    def deliver_performance_report(self, report: ClientPerformanceReport) -> None: ...
