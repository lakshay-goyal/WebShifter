"""Application use cases, with injected providers and durable state."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from uuid import uuid4
from zoneinfo import ZoneInfo

from .domain import CampaignBrief, CampaignDraft, Message, Period, Snapshot, TenantConfig
from .graph import PremiumReviewGraph
from .policy import ApprovalService, SendPolicy
from .ports import (
    ApplicationRepository,
    CampaignRepository,
    ContentService,
    DeliveryProvider,
    EmailRenderer,
    JobRepository,
    PrivacyAdministration,
    SnapshotRepository,
    SnapshotSource,
)


class ReviewJobService:
    def __init__(
        self,
        config: TenantConfig,
        graph: PremiumReviewGraph,
        repository: JobRepository,
        privacy: PrivacyAdministration | None = None,
    ):
        self.config, self.graph, self.repository = config, graph, repository
        self.privacy = privacy

    def run(self, cadence: str, now: datetime, end: datetime | None = None) -> dict:
        if cadence not in {"daily", "weekly", "monthly"}:
            raise ValueError("cadence must be daily, weekly or monthly")
        local = now.astimezone(ZoneInfo(self.config.timezone))
        end = end or local.replace(hour=0, minute=0, second=0, microsecond=0)
        if end.tzinfo is None or end > now:
            raise ValueError("report end must be timezone-aware and not in the future")
        if cadence == "monthly":
            end = end.replace(day=1)
            start = (end - timedelta(days=1)).replace(day=1)
        else:
            start = end - timedelta(days=1 if cadence == "daily" else 7)
        identifier = f"{cadence}-{end.astimezone(UTC).strftime('%Y%m%dT%H%M%SZ')}"
        if not self.repository.claim_job(self.config.id, identifier, now):
            previous = self.repository.get(self.config.id, "report", identifier)
            return {
                "status": "already_completed" if previous else "already_running",
                "report_id": identifier,
                "artifacts": previous.get("artifacts", {}) if previous else {},
            }
        try:
            if self.privacy:
                self.privacy.retain(self.config.id, now, self.config.retention_days)
            result = self.graph.run(
                {
                    "tenant_id": self.config.id,
                    "cadence": cadence,
                    "period": Period(start=start, end=end),
                    "report_id": identifier,
                    "history_start": max(
                        start - timedelta(days=self.config.history_days),
                        now - timedelta(days=self.config.retention_days),
                    ),
                    "collected_until": now,
                }
            )
            summary = {
                "status": "completed",
                "report_id": identifier,
                "artifacts": result["artifacts"],
            }
            self.repository.finish_job(self.config.id, identifier, summary)
            return summary
        except Exception as error:
            # Credentials and provider response bodies must not appear in operational logs.
            self.repository.fail_job(self.config.id, identifier, type(error).__name__)
            raise


class SnapshotService:
    def __init__(
        self, config: TenantConfig, source: SnapshotSource, repository: SnapshotRepository
    ):
        self.config, self.source, self.repository = config, source, repository

    def refresh(self, now: datetime) -> Snapshot:
        snapshot = self.source.collect(
            self.config.id,
            now - timedelta(days=min(self.config.history_days, self.config.retention_days)),
            now,
        )
        if snapshot.tenant_id != self.config.id:
            raise ValueError("source returned a different tenant")
        snapshot = self.repository.save_snapshot(snapshot)
        return self.repository.enrich_snapshot(snapshot)


class CampaignService:
    def __init__(
        self,
        config: TenantConfig,
        composer: ContentService,
        validator,
        snapshots: SnapshotService,
        repository: CampaignRepository,
        approvals: ApprovalService,
    ):
        self.config, self.composer, self.validator = config, composer, validator
        self.snapshots, self.repository, self.approvals = snapshots, repository, approvals

    def draft(
        self,
        brief: CampaignBrief,
        customer_ids: list[str],
        now: datetime,
        scheduled_at: datetime | None = None,
    ) -> CampaignDraft:
        # Tenant-owned facts are the sole source for claims, regardless of caller-supplied data.
        if any(
            self.config.approved_facts.get(key) != value
            for key, value in brief.verified_facts.items()
        ):
            raise ValueError("brief includes facts absent from tenant approved_facts")
        if not customer_ids or len(customer_ids) != len(set(customer_ids)):
            raise ValueError("audience must be nonempty and contain unique customer IDs")
        snapshot = self.snapshots.refresh(now)
        known = {customer.id for customer in snapshot.customers}
        if not set(customer_ids) <= known:
            raise ValueError("audience includes an unknown customer")
        content = self.composer.compose(brief, snapshot)
        self.validator.validate(content, brief, snapshot)
        scheduled_at = scheduled_at or now
        if scheduled_at.tzinfo is None:
            raise ValueError("scheduled_at must include a timezone")
        draft = CampaignDraft(
            id=uuid4().hex,
            tenant_id=self.config.id,
            brief=brief,
            content=content,
            customer_ids=customer_ids,
            created_at=now,
            scheduled_at=scheduled_at,
            expires_at=scheduled_at + timedelta(days=2),
        )
        self.repository.put(self.config.id, "draft", draft.id, draft.model_dump(mode="json"))
        self.repository.audit(
            self.config.id,
            "campaign.drafted",
            {"draft_id": draft.id, "audience_size": len(customer_ids)},
        )
        return draft

    def get(self, draft_id: str) -> CampaignDraft:
        data = self.repository.get(self.config.id, "draft", draft_id)
        if not data:
            raise ValueError("unknown campaign draft")
        return CampaignDraft.model_validate(data)

    def queue(self, draft_id: str, now: datetime) -> int:
        draft = self.get(draft_id)
        if not self.approvals.is_approved(draft) or now >= draft.expires_at:
            raise ValueError("queue requires an approved, unchanged and unexpired draft")
        draft.status = "queued"
        self.repository.put(self.config.id, "draft", draft.id, draft.model_dump(mode="json"))
        count = self.repository.enqueue(draft, now)
        self.repository.audit(
            self.config.id, "campaign.queued", {"draft_id": draft.id, "new_messages": count}
        )
        return count

    def cancel(self, draft_id: str) -> None:
        draft = self.get(draft_id)
        draft.status = "cancelled"
        self.repository.put(self.config.id, "draft", draft.id, draft.model_dump(mode="json"))
        self.repository.audit(self.config.id, "campaign.cancelled", {"draft_id": draft.id})


class OutboxWorker:
    def __init__(
        self,
        config: TenantConfig,
        snapshots: SnapshotService,
        campaigns: CampaignService,
        policy: SendPolicy,
        validator,
        renderer: EmailRenderer,
        provider: DeliveryProvider,
        repository: ApplicationRepository,
    ):
        self.config, self.snapshots, self.campaigns = config, snapshots, campaigns
        self.policy, self.validator, self.renderer = policy, validator, renderer
        self.provider, self.repository = provider, repository

    def run(self, now: datetime, limit: int = 100) -> dict[str, int]:
        with self.repository.lease(self.config.id, "worker-lease", now) as acquired:
            if not acquired:
                return {"already_running": 1}
            return self._run(now, limit)

    def _run(self, now: datetime, limit: int) -> dict[str, int]:
        from .delivery import DeliveryRejected, DeliveryUncertain
        from .events import ProviderEventService

        if limit < 1 or limit > 1000:
            raise ValueError("worker limit must be between 1 and 1000")
        dry_run = bool(getattr(self.provider, "is_dry_run", False))
        if not dry_run and not self.config.live_sending:
            raise ValueError("live delivery requires live_sending=true in tenant configuration")
        events = ProviderEventService(self.repository)
        events.reconcile(self.config.id)
        snapshot = self.snapshots.refresh(now)
        wall_started = datetime.now(UTC)
        counts: dict[str, int] = {}
        for _ in range(limit):
            self.repository.heartbeat(self.config.id, "worker-lease", datetime.now(UTC))
            checked_at = now + (datetime.now(UTC) - wall_started)
            item = self.repository.claim_message(self.config.id, checked_at)
            if item is None:
                break
            status, detail, provider_id, retry_at = "skipped", None, None, None
            try:
                if not dry_run:
                    # Refresh before every external submission; exports preserve their true age.
                    snapshot = self.snapshots.refresh(checked_at)
                draft = self.campaigns.get(item["draft_id"])
                customer = next(
                    (
                        customer
                        for customer in snapshot.customers
                        if customer.id == item["customer_id"]
                    ),
                    None,
                )
                if customer is None:
                    detail = "customer no longer exists"
                else:
                    decision = self.policy.check(draft, customer, snapshot, checked_at)
                    if not decision.allowed:
                        detail = decision.reason
                        if decision.retry_at and decision.retry_at < draft.expires_at:
                            status, retry_at = "pending", decision.retry_at
                    else:
                        self.validator.validate(draft.content, draft.brief, snapshot)
                        from .links import CampaignLinkService

                        render_snapshot, render_config = CampaignLinkService().decorate(
                            snapshot, self.config, draft.id, item["id"]
                        )
                        envelope = self.renderer.render(
                            draft.content, render_snapshot, render_config, customer.email
                        )
                        provider_id = self.provider.send(envelope, item["id"])
                        status = "dry_run" if dry_run else "accepted"
                        if not dry_run:
                            message = Message(
                                id=item["id"],
                                customer_id=customer.id,
                                campaign_id=draft.id,
                                workflow_id=draft.brief.kind,
                                template_version=self.policy.approvals.digest(draft),
                                sent_at=checked_at,
                                provider_id=provider_id,
                                sending_cost=self.config.sending_cost_per_email,
                            )
                            self.repository.put(
                                self.config.id,
                                "message",
                                message.id,
                                message.model_dump(mode="json"),
                            )
                            snapshot.messages.append(message)
                            self.repository.put(
                                self.config.id,
                                "sent_content",
                                message.id,
                                {
                                    "customer_id": customer.id,
                                    "campaign_id": draft.id,
                                    "sent_at": checked_at.isoformat(),
                                    "template_version": message.template_version,
                                    "envelope": envelope.model_dump(mode="json"),
                                },
                            )
            except DeliveryRejected as error:
                status, detail = "failed", "provider rejected submission; review before retry"
                if error.retryable and item["attempts"] + 1 < 3:
                    status = "pending"
                    retry_at = checked_at + timedelta(minutes=2 ** item["attempts"])
                    detail = "definite transient rejection; bounded retry scheduled"
            except DeliveryUncertain:
                status, detail = (
                    "uncertain",
                    "provider submission outcome unknown; reconcile manually",
                )
            except ValueError as error:
                # Content and configuration errors happen before provider submission.
                status, detail = "skipped", str(error)[:300]
            except Exception:  # noqa: BLE001 - preserve ambiguous send for operator reconciliation
                status, detail = "uncertain", "unexpected error; verify provider before any retry"
            self.repository.finish_message(
                self.config.id,
                item["id"],
                status,
                checked_at,
                provider_id=provider_id if not dry_run else None,
                error=detail,
                due_at=retry_at,
            )
            events.reconcile(self.config.id)
            counts[status] = counts.get(status, 0) + 1
        events.reconcile(self.config.id)
        return counts
