"""Crm webhook delivery."""

from __future__ import annotations

import httpx

from whatsapp_agent_premium.data_models.application_exceptions import (
    ConfigurationError,
    DataCollectionError,
)
from whatsapp_agent_premium.data_models.performance_report_records import ClientPerformanceReport


class CrmWebhookReportDeliveryClient:
    """POST aggregate reports only to a configured authenticated CRM endpoint.

    Idempotency-Key is stable; the receiver must honor it. Report delivery is a
    separate retryable job, never part of the metric calculation transaction.
    """

    def __init__(self, url: str, token: str, client=None):
        if not url.startswith("https://") or not token:
            raise ConfigurationError("Report delivery requires HTTPS and a token")
        self.url, self.token = url, token
        self.client = client or httpx.Client(timeout=30, follow_redirects=False)

    def deliver_performance_report(self, report: ClientPerformanceReport) -> None:
        data = report.model_dump(mode="json")
        data["analysis"]["segments"] = {}
        try:
            result = self.client.post(
                self.url,
                json=data,
                headers={"Authorization": f"Bearer {self.token}", "Idempotency-Key": report.id},
            )
            result.raise_for_status()
        except httpx.HTTPError as exc:
            raise DataCollectionError(
                "Report delivery failed; report is retained for retry"
            ) from exc
