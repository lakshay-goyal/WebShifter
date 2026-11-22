"""Sales lead qualification."""

from __future__ import annotations

from decimal import Decimal
from typing import Any, ClassVar


class SalesLeadQualificationService:
    """Explainable buying-interest scoring from explicitly supplied business fields."""

    weights: ClassVar[dict[str, int]] = {
        "interested_product": 30,
        "budget": 20,
        "purchase_timing": 30,
        "quantity": 20,
    }

    def qualify_sales_lead(self, fields: dict[str, Any]) -> dict:
        evidence = []
        score = 0
        for key, weight in self.weights.items():
            value = fields.get(key)
            if key in {"budget", "quantity"}:
                valid = (
                    isinstance(value, (int, float, Decimal))
                    and not isinstance(value, bool)
                    and value > 0
                )
            else:
                valid = isinstance(value, str) and bool(value.strip())
            if valid:
                score += weight
                evidence.append(key)
        return {
            "score": score,
            "stage": "qualified_for_review" if score >= 70 else "needs_details",
            "evidence": evidence,
            "missing_fields": [k for k in self.weights if k not in evidence],
            "action": "Route to a person for a confirmed quote or sales decision.",
            "caveat": "A transparent heuristic, not a trained purchase-propensity prediction.",
        }
