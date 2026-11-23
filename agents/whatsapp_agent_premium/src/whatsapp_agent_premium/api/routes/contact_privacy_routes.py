"""Contact privacy routes."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from whatsapp_agent_premium.api.request_models import (
    ChangeHumanHandoffRequest,
    SendRequestedServiceReplyRequest,
)
from whatsapp_agent_premium.data_models.time_windows import get_current_utc_time


class ContactPrivacyApiRoutes:
    """Register only the contact privacy endpoints."""

    def __init__(self, application_factory, require_viewer_access, require_operator_access):
        factory = application_factory
        operator = require_operator_access
        router = APIRouter()

        @router.post(
            "/tenants/{tenant_id}/contacts/{contact_id}/handoff", dependencies=[Depends(operator)]
        )
        def change_contact_human_handoff(
            tenant_id: str, contact_id: str, body: ChangeHumanHandoffRequest
        ):
            factory.build_client_automation_service(tenant_id).set_contact_human_handoff(
                contact_id, body.active, get_current_utc_time()
            )
            return {"status": "human" if body.active else "bot"}

        @router.post(
            "/tenants/{tenant_id}/contacts/{contact_id}/service-reply",
            dependencies=[Depends(operator)],
        )
        def send_explicitly_requested_service_reply(
            tenant_id: str, contact_id: str, body: SendRequestedServiceReplyRequest
        ):
            return factory.build_client_automation_service(tenant_id).send_requested_service_reply(
                contact_id, body.text, body.idempotency_key, get_current_utc_time(), body.max_cost
            )

        @router.post(
            "/tenants/{tenant_id}/contacts/{contact_id}/opt-out", dependencies=[Depends(operator)]
        )
        def suppress_contact_marketing(tenant_id: str, contact_id: str):
            runtime = factory.build_client_automation_service(tenant_id)
            snapshot = runtime.collect_latest_protected_client_data(get_current_utc_time())
            contact = next((c for c in snapshot.contacts if c.id == contact_id), None)
            runtime.snapshots.suppress_contact_marketing(
                tenant_id,
                contact_id,
                "operator",
                get_current_utc_time(),
                contact.phone if contact else None,
            )
            return {"status": "suppressed"}

        @router.delete(
            "/tenants/{tenant_id}/contacts/{contact_id}", dependencies=[Depends(operator)]
        )
        def erase_contact_and_rewrite_reports(tenant_id: str, contact_id: str):
            factory.build_client_automation_service(tenant_id).erase_client_contact_data(
                contact_id, get_current_utc_time()
            )
            return {"status": "erased_locally"}

        @router.post("/tenants/{tenant_id}/cleanup", dependencies=[Depends(operator)])
        def remove_expired_client_history(tenant_id: str):
            return factory.build_client_automation_service(tenant_id).remove_expired_client_history(
                get_current_utc_time()
            )

        self.router = router
