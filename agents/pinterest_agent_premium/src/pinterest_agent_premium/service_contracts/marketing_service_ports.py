"""Small replaceable boundaries keep feature services independent of infrastructure."""

from datetime import datetime
from typing import Protocol

from ..domain_models.marketing_evidence_models import MerchantMarketingSnapshot
from ..domain_models.pin_publication_models import (
    PinContentDraft,
    PublicationReceipt,
    PublishingJobRecord,
    SelectedPinApproval,
)


class MerchantSnapshotSource(Protocol):
    def collect_merchant_snapshot(self, tenant_id: str) -> MerchantMarketingSnapshot: ...


class GrowthRecommendationProvider(Protocol):
    def recommend_growth_actions(self, tenant_id: str, evidence: dict) -> dict: ...


class PinPublicationProvider(Protocol):
    def publish_selected_pin(self, approval: SelectedPinApproval) -> PublicationReceipt: ...


class PinDraftRepository(Protocol):
    def save_pin_draft(self, draft: PinContentDraft) -> None: ...
    def load_pin_draft(self, tenant_id: str, draft_id: str) -> PinContentDraft: ...
    def list_pin_drafts(self, tenant_id: str) -> list[PinContentDraft]: ...


class PublishingJobRepository(Protocol):
    def save_approved_publishing_job(self, approval: SelectedPinApproval) -> str: ...
    def claim_next_due_job(self, tenant_id: str, now: datetime) -> PublishingJobRecord | None: ...
    def finish_publishing_job(
        self,
        tenant_id: str,
        job_id: str,
        status: str,
        detail: str,
        provider_pin_id: str | None = None,
    ) -> None: ...
    def list_publishing_jobs(self, tenant_id: str) -> list[dict]: ...
    def reconcile_uncertain_job(
        self, tenant_id: str, job_id: str, provider_pin_id: str, actor: str
    ) -> None: ...


class AiCallBudgetRepository(Protocol):
    def reserve_ai_call(self, tenant_id: str, month: str, allowance: int) -> None: ...


class GrowthReportWriter(Protocol):
    def write_growth_report(self, tenant_id: str, report: dict) -> str: ...


class GrowthReviewFeature(Protocol):
    def prepare_review_findings(
        self,
        snapshot: MerchantMarketingSnapshot,
        start: datetime,
        end: datetime,
        now: datetime,
    ) -> dict: ...
