"""Campaign and worker routes."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query

from whatsapp_agent_premium.api.request_models import (
    ApproveMarketingCampaignRequest,
    ChangeMessagingPauseRequest,
)
from whatsapp_agent_premium.data_models.marketing_campaign_records import (
    OutboundMarketingCampaign,
)
from whatsapp_agent_premium.data_models.time_windows import get_current_utc_time


class CampaignAndWorkerApiRoutes:
    """Register only the campaign and worker endpoints."""

    def __init__(self, application_factory, require_viewer_access, require_operator_access):
        factory = application_factory
        viewer = require_viewer_access
        operator = require_operator_access
        router = APIRouter()

        @router.get("/tenants/{tenant_id}/operations", dependencies=[Depends(viewer)])
        def get_client_operational_status(tenant_id: str):
            return {
                kind: factory.repository.list_tenant_records(tenant_id, kind)
                for kind in ("job", "outbox", "ai_usage", "runtime")
            }

        @router.post("/tenants/{tenant_id}/pause", dependencies=[Depends(operator)])
        def change_client_messaging_pause(tenant_id: str, body: ChangeMessagingPauseRequest):
            factory.repository.save_tenant_record(
                tenant_id, "runtime", "settings", {"id": "settings", "paused": body.paused}
            )
            factory.telemetry.record_audit_event(
                tenant_id, "runtime.pause", status=str(body.paused)
            )
            return body

        @router.post("/tenants/{tenant_id}/campaigns", dependencies=[Depends(operator)])
        def create_marketing_campaign_draft(tenant_id: str, body: OutboundMarketingCampaign):
            return factory.build_client_automation_service(
                tenant_id
            ).campaigns.create_campaign_draft(body, get_current_utc_time())

        @router.get("/tenants/{tenant_id}/campaigns", dependencies=[Depends(viewer)])
        def list_client_campaigns(tenant_id: str):
            return factory.repository.list_tenant_records(tenant_id, "campaign")

        @router.post(
            "/tenants/{tenant_id}/campaigns/{campaign_id}/approve", dependencies=[Depends(operator)]
        )
        def approve_reviewed_marketing_campaign(
            tenant_id: str, campaign_id: str, body: ApproveMarketingCampaignRequest
        ):
            return factory.build_client_automation_service(
                tenant_id
            ).campaigns.approve_reviewed_campaign(
                campaign_id, body.digest, body.reviewer, get_current_utc_time()
            )

        @router.post(
            "/tenants/{tenant_id}/campaigns/{campaign_id}/cancel", dependencies=[Depends(operator)]
        )
        def cancel_marketing_campaign(tenant_id: str, campaign_id: str):
            factory.build_client_automation_service(
                tenant_id
            ).campaigns.cancel_campaign_and_pending_messages(campaign_id)
            return {"status": "cancelled"}

        @router.post("/tenants/{tenant_id}/dispatch", dependencies=[Depends(operator)])
        def dispatch_due_approved_campaigns(
            tenant_id: str, limit: int = Query(default=100, ge=1, le=1000)
        ):
            return factory.build_client_automation_service(
                tenant_id
            ).campaigns.dispatch_due_approved_campaign_messages(get_current_utc_time(), limit)

        @router.post("/tenants/{tenant_id}/reconcile", dependencies=[Depends(operator)])
        def reconcile_pending_whatsapp_receipts(tenant_id: str):
            return factory.build_client_automation_service(
                tenant_id
            ).events.reconcile_pending_delivery_receipts(get_current_utc_time())

        @router.post("/tenants/{tenant_id}/journeys/propose", dependencies=[Depends(operator)])
        def propose_customer_journey_campaigns(tenant_id: str):
            return factory.build_client_automation_service(
                tenant_id
            ).propose_customer_journey_campaigns(get_current_utc_time())

        self.router = router
