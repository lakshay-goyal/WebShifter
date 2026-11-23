"""Synthetic client data."""

from __future__ import annotations

from datetime import timedelta


class SyntheticClientDataFactory:
    def create_synthetic_client_snapshot(self, now):
        """Return fictional client data for offline examples; no real account is contacted."""

        def at(days=0, hours=0):
            return (now - timedelta(days=days, hours=hours)).isoformat()

        return {
            "tenant_id": "demo",
            "collected_at": at(),
            "capabilities": {
                "delivery": True,
                "read": True,
                "reply": True,
                "click": True,
                "consent": True,
                "conversations": True,
                "cost": True,
            },
            "contacts": [
                {
                    "id": "demo-c1",
                    "phone": "+919999999991",
                    "country": "IN",
                    "customer_id": "demo-customer1",
                    "identity_verified": True,
                    "marketing_consent": "granted",
                    "consent_at": at(20),
                    "consent_evidence": "Synthetic example: explicit WhatsApp opt-in",
                },
                {
                    "id": "demo-c2",
                    "phone": "+919999999992",
                    "country": "IN",
                    "marketing_consent": "granted",
                    "consent_at": at(20),
                    "consent_evidence": "Synthetic example: explicit WhatsApp opt-in",
                },
            ],
            "products": [
                {
                    "id": "demo-shoe",
                    "title": "Demo lightweight running shoe",
                    "price": "2400",
                    "currency": "INR",
                    "available": True,
                    "category": "running",
                    "url": "https://example.com/products/demo-shoe",
                    "facts": {"material": "mesh"},
                }
            ],
            "orders": [
                {
                    "id": "demo-order1",
                    "customer_id": "demo-customer1",
                    "created_at": at(2),
                    "total": "2400",
                    "currency": "INR",
                    "product_ids": ["demo-shoe"],
                    "campaign_id": "demo-previous",
                }
            ],
            "messages": [
                {
                    "id": "demo-m1",
                    "contact_id": "demo-c1",
                    "occurred_at": at(3),
                    "direction": "outbound",
                    "status": "read",
                    "campaign_id": "demo-previous",
                    "delivered_at": at(3),
                    "read_at": at(3),
                    "cost": "1",
                    "currency": "INR",
                }
            ],
            "interactions": [
                {
                    "id": "demo-i1",
                    "contact_id": "demo-c1",
                    "occurred_at": at(2),
                    "kind": "choice",
                    "option_id": "browse",
                    "option_label": "Browse products",
                    "from_node": "welcome",
                    "to_node": "products",
                    "accepted": True,
                    "workflow_version": "demo-v1",
                }
            ],
            "events": [
                {
                    "id": "demo-cart",
                    "kind": "checkout.abandoned",
                    "occurred_at": at(hours=3),
                    "contact_id": "demo-c2",
                    "checkout_token": "demo-checkout-token",
                    "product_ids": ["demo-shoe"],
                    "data": {"confirmed_abandoned": True},
                }
            ],
            "warnings": ["Synthetic demonstration data; no live store or provider was contacted."],
        }
