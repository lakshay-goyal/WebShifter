"""Customer support triage."""

from __future__ import annotations

from whatsapp_agent_premium.data_models.collected_client_data import CollectedClientData
from whatsapp_agent_premium.data_models.commerce_records import CustomerContact


class CustomerSupportTriageService:
    """Read-only order facts require a resource-bound verified customer association."""

    def triage_customer_support_request(
        self,
        snapshot: CollectedClientData,
        query: str,
        contact: CustomerContact,
        order_id: str | None = None,
    ) -> dict:
        # A verified record from a different tenant is not a grant on this snapshot.
        canonical = next((c for c in snapshot.contacts if c.id == contact.id), None)
        lowered = query.casefold()
        sensitive = any(
            word in lowered
            for word in (
                "refund",
                "cancel",
                "payment",
                "password",
                "otp",
                "complaint",
                "human",
                "person",
            )
        )
        if contact.human_active or (canonical and canonical.human_active) or sensitive:
            return {
                "handoff": True,
                "reason": "Human assistance required; no account or order action was executed.",
            }
        if order_id is not None:
            if (
                canonical is None
                or not canonical.identity_verified
                or not canonical.customer_id
                or canonical.customer_id != contact.customer_id
            ):
                return {
                    "handoff": True,
                    "reason": "Verify the customer through the approved account-link process.",
                }
            order = next(
                (
                    o
                    for o in snapshot.orders
                    if o.id == order_id and o.customer_id == canonical.customer_id
                ),
                None,
            )
            if order is None:
                return {"handoff": True, "reason": "No authorized order was found."}
            return {
                "handoff": False,
                "order": {"id": order.id, "status": order.status},
                "reason": "Read-only verified order status; delivery promises are not inferred.",
            }
        return {
            "handoff": True,
            "reason": "No verified answer source was supplied; route to customer support.",
        }
