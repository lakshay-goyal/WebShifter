"""Named, authenticated operations consumed by both platform plugins."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any, Literal

from fastapi import APIRouter, Header, HTTPException
from pydantic import AwareDatetime, Field

from .bridge_services import (
    PreferenceConflict,
    PremiumDashboardService,
    PremiumFeedbackService,
    PremiumIntegrationLifecycle,
)
from .domain import CampaignBrief, Period, Record


class JourneyRequest(Record):
    create_drafts: bool = False
    limit: int = Field(default=25, ge=1, le=100)


class PreferenceRequest(Record):
    settings: dict[str, Any]
    expected_revision: str = Field(min_length=1, max_length=100)


class ExperimentRequest(Record):
    experiment_id: str = Field(min_length=1, max_length=100)
    control_brief: CampaignBrief
    variant_brief: CampaignBrief
    customer_ids: list[str] = Field(min_length=1, max_length=10000)
    start: AwareDatetime
    end: AwareDatetime
    primary_metric: Literal[
        "conversion_rate", "revenue_per_customer", "contribution_per_customer"
    ] = "conversion_rate"


class SenderAuditRequest(Record):
    domain_id: str = Field(min_length=1, max_length=100)
    domain: str = Field(min_length=1, max_length=255)


class ErasureRequest(Record):
    customer_id: str = Field(min_length=1, max_length=200)
    confirm: str = Field(min_length=1, max_length=200)


class TenantConfirmation(Record):
    confirm: str = Field(min_length=1, max_length=64)


class PauseRequest(Record):
    reason: str = Field(default="platform integration disabled", max_length=200)


class PremiumPluginRouter:
    def __init__(self, context):
        self.context = context
        self.factory = context.factory
        self.repository = self.factory.repository
        self.dashboard = PremiumDashboardService(self.repository)
        self.feedback = PremiumFeedbackService(self.repository)
        self.lifecycle = PremiumIntegrationLifecycle(self.repository, self.factory.preferences)
        self.router = APIRouter(prefix="/v1/tenants/{tenant_id}")
        self._register()

    def coordinator(self, tenant_id: str):
        from .experiment_coordinator import ExperimentCoordinator

        application = self.factory.build(tenant_id)
        return ExperimentCoordinator(
            application.config, self.repository, application.campaigns, application.snapshots
        )

    def _register(self) -> None:
        router = self.router

        @router.get("/capabilities")
        def capabilities(tenant_id: str, authorization: str | None = Header(default=None)):
            self.context.authorize(tenant_id, authorization)
            return {
                "feature": "email_agent_premium",
                "version": "1",
                "schema_version": 1,
                "features": [
                    "reports",
                    "daily_diagnostics",
                    "weekly_analysis",
                    "monthly_strategy",
                    "segments",
                    "recommendations",
                    "journeys",
                    "campaigns",
                    "experiments",
                    "calendar",
                    "sender_audit",
                    "settings",
                    "feedback_sync",
                    "privacy",
                ],
            }

        @router.get("/dashboard")
        def dashboard(tenant_id: str, authorization: str | None = Header(default=None)):
            self.context.authorize(tenant_id, authorization)
            return self.dashboard.dashboard(
                tenant_id, operator=self.context.is_operator(tenant_id, authorization)
            )

        @router.get("/campaigns")
        def campaigns(tenant_id: str, authorization: str | None = Header(default=None)):
            self.context.authorize(tenant_id, authorization, operator=True)
            return self.repository.list(tenant_id, "draft")

        @router.post("/campaigns/{draft_id}/preview")
        def preview(
            tenant_id: str, draft_id: str, authorization: str | None = Header(default=None)
        ):
            from .delivery import BrandedEmailRenderer, RecipientLinkBuilder

            self.context.authorize(tenant_id, authorization, operator=True)
            application = self.factory.build(tenant_id)
            draft = application.campaigns.get(draft_id)
            snapshot = application.snapshots.refresh(datetime.now(UTC))
            application.campaigns.validator.validate(draft.content, draft.brief, snapshot)
            customer = next(
                (
                    item
                    for item in snapshot.customers
                    if item.id in draft.customer_ids and item.email
                ),
                None,
            )
            if customer is None:
                raise ValueError("preview has no current recipient")
            signer = RecipientLinkBuilder(
                self.context.secrets.require(application.config.link_secret_env)
            )
            envelope = BrandedEmailRenderer(signer).render(
                draft.content, snapshot, application.config, customer.email
            )
            return {"subject": envelope.subject, "html": envelope.html, "text": envelope.text}

        @router.get("/audience")
        def audience(tenant_id: str, authorization: str | None = Header(default=None)):
            self.context.authorize(tenant_id, authorization, operator=True)
            application = self.factory.build(tenant_id)
            now = datetime.now(UTC)
            snapshot = application.snapshots.refresh(now)
            if len(snapshot.customers) > 10000 or len(snapshot.products) > 10000:
                raise HTTPException(413, "audience exceeds the bounded dashboard response")
            analysis = application.analyzer.analyze(
                snapshot, Period(start=now - timedelta(days=7), end=now)
            )
            return {
                "customers": [
                    {
                        "id": item.id,
                        "first_name": item.first_name,
                        "marketing_consent": item.marketing_consent,
                        "suppressed": item.suppressed,
                    }
                    for item in snapshot.customers
                ],
                "products": [item.model_dump(mode="json") for item in snapshot.products],
                "segments": [item.model_dump(mode="json") for item in analysis.segments],
                "recommendations": analysis.recommendations,
                "findings": [item.model_dump(mode="json") for item in analysis.findings],
                "limitations": analysis.limitations,
                "coverage": snapshot.coverage,
                "collected_at": snapshot.collected_at.isoformat(),
            }

        @router.post("/journeys")
        def journeys(
            tenant_id: str, body: JourneyRequest, authorization: str | None = Header(default=None)
        ):
            from .journey_service import JourneyDraftService

            self.context.authorize(tenant_id, authorization, operator=True)
            return JourneyDraftService(self.factory.build(tenant_id)).run(
                datetime.now(UTC), create_drafts=body.create_drafts, limit=body.limit
            )

        @router.get("/experiments")
        def experiments(tenant_id: str, authorization: str | None = Header(default=None)):
            self.context.authorize(tenant_id, authorization, operator=True)
            return self.repository.list(tenant_id, "experiment")

        @router.get("/experiments/{experiment_id}")
        def experiment(
            tenant_id: str, experiment_id: str, authorization: str | None = Header(default=None)
        ):
            self.context.authorize(tenant_id, authorization, operator=True)
            record = self.repository.get(tenant_id, "experiment", experiment_id)
            if record is None:
                raise HTTPException(404, "experiment not found")
            return record

        @router.post("/experiments")
        def create_experiment(
            tenant_id: str,
            body: ExperimentRequest,
            authorization: str | None = Header(default=None),
        ):
            self.context.authorize(tenant_id, authorization, operator=True)
            return self.coordinator(tenant_id).prepare(
                body.experiment_id,
                body.control_brief,
                body.variant_brief,
                body.customer_ids,
                body.start,
                body.end,
                datetime.now(UTC),
                body.primary_metric,
            )

        @router.post("/experiments/{experiment_id}/queue")
        def queue_experiment(
            tenant_id: str, experiment_id: str, authorization: str | None = Header(default=None)
        ):
            self.context.authorize(tenant_id, authorization, operator=True)
            return self.coordinator(tenant_id).queue(experiment_id, datetime.now(UTC))

        @router.post("/experiments/{experiment_id}/evaluate")
        def evaluate_experiment(
            tenant_id: str, experiment_id: str, authorization: str | None = Header(default=None)
        ):
            self.context.authorize(tenant_id, authorization, operator=True)
            return self.coordinator(tenant_id).evaluate(experiment_id, datetime.now(UTC))

        @router.get("/settings")
        def settings(tenant_id: str, authorization: str | None = Header(default=None)):
            self.context.authorize(tenant_id, authorization, operator=True)
            return self.factory.preferences.read(tenant_id)

        @router.post("/settings")
        def update_settings(
            tenant_id: str,
            body: PreferenceRequest,
            authorization: str | None = Header(default=None),
        ):
            self.context.authorize(tenant_id, authorization, operator=True)
            if self.repository.get(tenant_id, "tenant_erased", "active"):
                raise HTTPException(410, "tenant erased")
            try:
                return self.factory.preferences.update(
                    tenant_id, body.settings, body.expected_revision
                )
            except PreferenceConflict:
                raise HTTPException(409, "settings changed; reload before saving") from None

        @router.post("/reports/{report_id}/send")
        def send_report(
            tenant_id: str, report_id: str, authorization: str | None = Header(default=None)
        ):
            from .reporting_delivery import ReportEmailService

            self.context.authorize(tenant_id, authorization, operator=True)
            application = self.factory.build(tenant_id)
            return ReportEmailService(
                application.config, self.repository, application.provider
            ).send(report_id, datetime.now(UTC))

        @router.post("/sender-audit")
        def sender_audit(
            tenant_id: str,
            body: SenderAuditRequest,
            authorization: str | None = Header(default=None),
        ):
            from .connectors import SenderDomainAuditor

            self.context.authorize(tenant_id, authorization, operator=True)
            config = self.factory.preferences.tenant(tenant_id)
            return (
                SenderDomainAuditor(
                    body.domain_id, key_env=config.provider_key_env, expected_domain=body.domain
                )
                .audit(tenant_id)
                .model_dump(mode="json")
            )

        @router.get("/sync-state")
        def sync_state(tenant_id: str, authorization: str | None = Header(default=None)):
            self.context.authorize(tenant_id, authorization, operator=True)
            return self.feedback.snapshot(tenant_id)

        @router.post("/privacy/erase")
        def erase(
            tenant_id: str, body: ErasureRequest, authorization: str | None = Header(default=None)
        ):
            self.context.authorize(tenant_id, authorization, operator=True)
            if body.confirm != body.customer_id:
                raise ValueError("erasure confirmation mismatch")
            now = datetime.now(UTC)
            with self.repository.lease(tenant_id, "worker-lease", now) as acquired:
                if not acquired:
                    raise HTTPException(409, "worker active; retry privacy propagation")
                return self.factory.privacy.erase_customer(tenant_id, body.customer_id, now)

        @router.post("/privacy/retain")
        def retain(tenant_id: str, authorization: str | None = Header(default=None)):
            self.context.authorize(tenant_id, authorization, operator=True)
            config = self.factory.preferences.tenant(tenant_id)
            return self.factory.privacy.retain(tenant_id, datetime.now(UTC), config.retention_days)

        @router.post("/pause")
        def pause(
            tenant_id: str, body: PauseRequest, authorization: str | None = Header(default=None)
        ):
            self.context.authorize(tenant_id, authorization, operator=True)
            return self.lifecycle.pause(tenant_id, body.reason)

        @router.post("/resume")
        def resume(
            tenant_id: str,
            body: TenantConfirmation,
            authorization: str | None = Header(default=None),
        ):
            self.context.authorize(tenant_id, authorization, operator=True)
            return self.lifecycle.resume(tenant_id, body.confirm)

        @router.post("/privacy/erase-tenant")
        def erase_tenant(
            tenant_id: str,
            body: TenantConfirmation,
            authorization: str | None = Header(default=None),
        ):
            self.context.authorize(tenant_id, authorization, operator=True)
            if body.confirm != tenant_id:
                raise ValueError("tenant erasure confirmation mismatch")
            now = datetime.now(UTC)
            with self.repository.lease(tenant_id, "worker-lease", now) as acquired:
                if not acquired:
                    raise HTTPException(409, "worker active; retry tenant erasure")
                return self.factory.privacy.erase_tenant(tenant_id, now)
