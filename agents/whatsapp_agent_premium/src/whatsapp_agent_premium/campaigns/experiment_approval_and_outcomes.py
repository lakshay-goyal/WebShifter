"""Experiment approval and outcomes."""

from __future__ import annotations

from datetime import datetime

from whatsapp_agent_premium.campaigns.experiment_assignment_and_statistics import (
    ExperimentAssignmentAndStatisticsService,
)
from whatsapp_agent_premium.data_models.application_exceptions import (
    MessagePolicyViolationError,
    OperationConflictError,
)
from whatsapp_agent_premium.data_models.collected_client_data import CollectedClientData
from whatsapp_agent_premium.data_models.marketing_campaign_records import (
    OutboundMarketingCampaign,
)
from whatsapp_agent_premium.data_models.time_windows import TimeWindow
from whatsapp_agent_premium.persistence.tenant_repository_contract import TenantRecordRepository


class ExperimentApprovalAndOutcomeService:
    """Persist approved experiment assignments and evaluate verified purchase outcomes."""

    def __init__(self, tenant_id: str, repository: TenantRecordRepository, strategy=None):
        self.tenant_id, self.repository = tenant_id, repository
        self.strategy = strategy or ExperimentAssignmentAndStatisticsService()

    def create_experiment_plan(
        self,
        experiment_id: str,
        snapshot: CollectedClientData,
        contact_ids: list[str],
        window: TimeWindow,
        min_sample: int = 100,
    ) -> dict:
        if snapshot.tenant_id != self.tenant_id:
            raise MessagePolicyViolationError("Experiment tenant mismatch")
        eligible = {
            c.id
            for c in snapshot.contacts
            if c.marketing_consent == "granted" and c.consent_evidence and c.consent_at
        }
        if not set(contact_ids) <= eligible:
            raise MessagePolicyViolationError("Experiment includes unknown or unconsented contacts")
        plan = self.strategy.create_frozen_experiment_assignment_plan(
            self.tenant_id, experiment_id, contact_ids, min_sample=min_sample
        )
        plan.update(window=window.model_dump(mode="json"), status="draft")
        with self.repository.tenant_transaction(self.tenant_id):
            if self.repository.get_optional_tenant_record(
                self.tenant_id, "experiment", experiment_id
            ):
                raise OperationConflictError("Experiment IDs and assignments are immutable")
            self.repository.save_tenant_record(self.tenant_id, "experiment", experiment_id, plan)
        return plan

    def approve_experiment_plan(self, experiment_id: str, actor: str) -> dict:
        with self.repository.tenant_transaction(self.tenant_id):
            plan = self.repository.get_required_tenant_record(
                self.tenant_id, "experiment", experiment_id
            )
            plan.update(status="approved", approved_by=actor)
            self.repository.save_tenant_record(self.tenant_id, "experiment", experiment_id, plan)
            return plan

    def validate_campaign_experiment_assignment(self, campaign: OutboundMarketingCampaign):
        if not campaign.experiment_id:
            if campaign.experiment_group:
                raise MessagePolicyViolationError("Experiment group requires a frozen experiment")
            return
        plan = self.repository.get_required_tenant_record(
            self.tenant_id, "experiment", campaign.experiment_id
        )
        window = TimeWindow.model_validate(plan["window"])
        if plan["status"] != "approved" or campaign.experiment_group not in {"control", "variant"}:
            raise MessagePolicyViolationError(
                "Approved experiment and explicit treatment group required"
            )
        if any(
            plan["assignments"].get(cid) != campaign.experiment_group
            for cid in campaign.contact_ids
        ):
            raise MessagePolicyViolationError(
                "Audience violates frozen treatment assignments or includes holdout"
            )
        if campaign.scheduled_at < window.start or campaign.expires_at > window.end:
            raise MessagePolicyViolationError("Campaign must fit the frozen experiment window")

    def evaluate_verified_experiment_outcomes(
        self, experiment_id: str, snapshot: CollectedClientData, now: datetime
    ) -> dict:
        if snapshot.tenant_id != self.tenant_id:
            raise MessagePolicyViolationError("Experiment outcomes belong to a different tenant")
        plan = self.repository.get_required_tenant_record(
            self.tenant_id, "experiment", experiment_id
        )
        window = TimeWindow.model_validate(plan["window"])
        customer_contact = {
            c.customer_id: c.id for c in snapshot.contacts if c.identity_verified and c.customer_id
        }
        converted = {
            customer_contact[o.customer_id]
            for o in snapshot.orders
            if o.customer_id in customer_contact
            and window.contains_timestamp(o.created_at)
            and o.status not in {"cancelled", "voided", "pending", "failed"}
        }
        outcomes = {g: {"assigned": 0, "converted": 0} for g in ("control", "variant", "holdout")}
        for cid, group in plan["assignments"].items():
            outcomes[group]["assigned"] += 1
            outcomes[group]["converted"] += int(cid in converted)
        result = self.strategy.evaluate(
            outcomes,
            min_sample=plan["min_sample"],
            window_closed=now >= window.end,
            randomization_verified=plan["status"] == "approved",
        )
        linked = {c.id for c in snapshot.contacts if c.identity_verified and c.customer_id}
        if (
            snapshot.capabilities.get("orders") is not True
            or not set(plan["assignments"]) <= linked
        ):
            result.update(
                status="insufficient_outcome_coverage",
                winner=None,
                incremental_conversion_estimate=None,
            )
            result["caveats"].append(
                "Complete order coverage and verified customer links for all assigned recipients are required."
            )
        result.update(id=experiment_id, outcomes=outcomes, evaluated_at=now.isoformat())
        self.repository.save_tenant_record(
            self.tenant_id, "experiment_result", experiment_id, result
        )
        return result
