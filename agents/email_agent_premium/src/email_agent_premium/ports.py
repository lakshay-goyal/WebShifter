"""Small substitutable interfaces; business services depend on these ports."""

from __future__ import annotations

from contextlib import AbstractContextManager
from datetime import datetime
from typing import Any, Protocol

from .domain import (
    Analysis,
    CampaignBrief,
    CampaignContent,
    CampaignDraft,
    Envelope,
    Event,
    InsightBundle,
    Period,
    Snapshot,
    TenantConfig,
)


class SnapshotSource(Protocol):
    def collect(self, tenant_id: str, since: datetime, until: datetime) -> Snapshot: ...


class AnalysisService(Protocol):
    def analyze(self, snapshot: Snapshot, period: Period) -> Analysis: ...


class ReasoningService(Protocol):
    def review(self, analysis: Analysis, snapshot: Snapshot) -> InsightBundle: ...


class ContentService(Protocol):
    def compose(self, brief: CampaignBrief, snapshot: Snapshot) -> CampaignContent: ...


class DeliveryProvider(Protocol):
    def send(self, envelope: Envelope, idempotency_key: str) -> str: ...


class EmailRenderer(Protocol):
    def render(
        self, content: CampaignContent, snapshot: Snapshot, config: TenantConfig, recipient: str
    ) -> Envelope: ...


class ReportRenderer(Protocol):
    def render(self, analysis: Analysis, insights: InsightBundle) -> str: ...


class RecordRepository(Protocol):
    def put(self, tenant: str, kind: str, identifier: str, data: dict[str, Any]) -> None: ...
    def get(self, tenant: str, kind: str, identifier: str) -> dict[str, Any] | None: ...
    def list(self, tenant: str, kind: str) -> list[dict[str, Any]]: ...
    def list_items(self, tenant: str, kind: str) -> list[tuple[str, dict[str, Any]]]: ...
    def audit(self, tenant: str, action: str, detail: dict[str, Any]) -> None: ...


class SnapshotRepository(RecordRepository, Protocol):
    def save_snapshot(self, snapshot: Snapshot) -> Snapshot: ...
    def enrich_snapshot(self, snapshot: Snapshot) -> Snapshot: ...
    def record_event(self, tenant: str, event: Event) -> bool: ...
    def suppress(self, tenant: str, customer_id: str, reason: str) -> None: ...


class JobRepository(RecordRepository, Protocol):
    def claim_job(self, tenant: str, identifier: str, now: datetime) -> bool: ...
    def finish_job(self, tenant: str, identifier: str, result: dict[str, Any]) -> None: ...
    def fail_job(self, tenant: str, identifier: str, error: str) -> None: ...
    def lease(self, tenant: str, name: str, now: datetime) -> AbstractContextManager[bool]: ...
    def heartbeat(self, tenant: str, name: str, now: datetime) -> None: ...


class CampaignRepository(RecordRepository, Protocol):
    def enqueue(self, draft: CampaignDraft, now: datetime) -> int: ...
    def claim_message(self, tenant: str, now: datetime) -> dict[str, Any] | None: ...
    def finish_message(
        self,
        tenant: str,
        identifier: str,
        status: str,
        now: datetime,
        *,
        provider_id: str | None = None,
        error: str | None = None,
        due_at: datetime | None = None,
    ) -> None: ...
    def outbox(self, tenant: str) -> list[dict[str, Any]]: ...
    def correlate(self, tenant: str, provider_id: str) -> dict[str, Any] | None: ...


class BudgetRepository(RecordRepository, Protocol):
    def reserve_ai_call(self, tenant: str, month: str, limit: int, now: datetime) -> None: ...


class ApplicationRepository(
    SnapshotRepository, JobRepository, CampaignRepository, BudgetRepository, Protocol
):
    """Composition-root contract; individual services use narrower ports."""


class PrivacyAdministration(Protocol):
    def retain(self, tenant_id: str, now: datetime, days: int = 180) -> dict[str, int]: ...
    def erase_customer(self, tenant_id: str, customer_id: str, now: datetime) -> dict[str, int]: ...
    def erase_tenant(self, tenant_id: str, now: datetime) -> dict[str, int]: ...


class ReportPublisher(Protocol):
    def publish(
        self, report_id: str, analysis: Analysis, insights: InsightBundle
    ) -> dict[str, str]: ...
