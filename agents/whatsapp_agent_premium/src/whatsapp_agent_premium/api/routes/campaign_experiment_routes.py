"""Campaign experiment routes."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from whatsapp_agent_premium.api.request_models import CreateCampaignExperimentRequest
from whatsapp_agent_premium.data_models.time_windows import get_current_utc_time


class CampaignExperimentApiRoutes:
    """Register only the campaign experiment endpoints."""

    def __init__(self, application_factory, require_viewer_access, require_operator_access):
        factory = application_factory
        operator = require_operator_access
        router = APIRouter()

        @router.post("/tenants/{tenant_id}/experiments", dependencies=[Depends(operator)])
        def create_campaign_experiment_plan(tenant_id: str, body: CreateCampaignExperimentRequest):
            runtime = factory.build_client_automation_service(tenant_id)
            return runtime.campaigns.experiments.create_experiment_plan(
                body.id,
                runtime.collect_latest_protected_client_data(get_current_utc_time()),
                body.contact_ids,
                body.window,
                body.min_sample,
            )

        @router.post(
            "/tenants/{tenant_id}/experiments/{experiment_id}/approve",
            dependencies=[Depends(operator)],
        )
        def approve_campaign_experiment_plan(tenant_id: str, experiment_id: str):
            return factory.build_client_automation_service(
                tenant_id
            ).campaigns.experiments.approve_experiment_plan(experiment_id, "authenticated operator")

        @router.post(
            "/tenants/{tenant_id}/experiments/{experiment_id}/evaluate",
            dependencies=[Depends(operator)],
        )
        def evaluate_campaign_experiment_outcomes(tenant_id: str, experiment_id: str):
            runtime = factory.build_client_automation_service(tenant_id)
            return runtime.campaigns.experiments.evaluate_verified_experiment_outcomes(
                experiment_id,
                runtime.collect_latest_protected_client_data(get_current_utc_time()),
                get_current_utc_time(),
            )

        self.router = router
