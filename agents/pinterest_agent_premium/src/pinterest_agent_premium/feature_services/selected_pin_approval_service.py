"""The operator selects an individual immutable draft and its exact schedule."""

from datetime import datetime

from ..domain_models.pin_publication_models import SelectedPinApproval


class SelectedPinApprovalService:
    def __init__(self, configuration, draft_repository, job_repository):
        self._configuration = configuration
        self._drafts = draft_repository
        self._jobs = job_repository

    def approve_and_schedule_selected_pin(
        self, draft_id: str, actor: str, publish_at: datetime, expires_at: datetime, now: datetime
    ) -> str:
        draft = self._drafts.load_pin_draft(self._configuration.tenant_id, draft_id)
        if publish_at < now or expires_at <= publish_at:
            raise ValueError("Schedule must be current/future and expire after publication")
        approval = SelectedPinApproval(
            tenant_id=self._configuration.tenant_id,
            draft=draft,
            approved_by=actor,
            approved_at=now,
            publish_at=publish_at,
            expires_at=expires_at,
            account_id=self._configuration.pinterest_account_id,
            configuration_fingerprint=self._configuration.calculate_publication_configuration_fingerprint(),
            mode="live" if self._configuration.live_publication_enabled else "dry_run",
        )
        return self._jobs.save_approved_publishing_job(approval)
