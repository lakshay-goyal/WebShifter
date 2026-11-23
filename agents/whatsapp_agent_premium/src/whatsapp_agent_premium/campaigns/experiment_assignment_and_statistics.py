"""Experiment assignment and statistics."""

from __future__ import annotations

from hashlib import sha256
from math import sqrt


class ExperimentAssignmentAndStatisticsService:
    """An experiment plan is reviewable data; this class never sends or promotes."""

    groups = ("control", "variant", "holdout")

    def assign_contact_to_experiment_group(
        self, tenant_id: str, experiment_id: str, contact_id: str
    ) -> str:
        if not tenant_id or not experiment_id or not contact_id:
            raise ValueError("Stable tenant, experiment and contact IDs are required")
            # Length prefixes avoid collisions when IDs contain punctuation.
        key = "".join(f"{len(part)}:{part}" for part in (tenant_id, experiment_id, contact_id))
        bucket = int.from_bytes(sha256(key.encode()).digest()[:8], "big") % 100
        return "holdout" if bucket < 10 else "control" if bucket < 55 else "variant"

    def create_frozen_experiment_assignment_plan(
        self,
        tenant_id: str,
        experiment_id: str,
        contact_ids: list[str],
        primary_metric: str = "conversion",
        min_sample: int = 100,
    ) -> dict:
        if primary_metric != "conversion":
            raise ValueError("This initial experiment evaluator supports binary conversion only")
        if min_sample < 30:
            raise ValueError("At least 30 assigned recipients per group are required")
        if len(set(contact_ids)) != len(contact_ids):
            raise ValueError("Experiment audience must contain unique contact IDs")
        return {
            "id": experiment_id,
            "tenant_id": tenant_id,
            "primary_metric": primary_metric,
            "min_sample": min_sample,
            "assignments": {
                cid: self.assign_contact_to_experiment_group(tenant_id, experiment_id, cid)
                for cid in sorted(contact_ids)
            },
            "requires_approval": True,
            "holdout_sends": False,
            "stopping_rule": "Analyze only after the frozen evaluation window closes and minimum sample is met.",
            "promotion": "Operator approval required; never automatically promote a variant.",
        }

    def evaluate_control_variant_and_holdout_results(
        self,
        outcomes: dict[str, dict],
        min_sample: int = 100,
        window_closed: bool = False,
        randomization_verified: bool = False,
    ) -> dict:
        if min_sample < 30:
            raise ValueError("Minimum sample must be at least 30 per group")
        if set(outcomes) != set(self.groups):
            raise ValueError("Control, variant and no-message holdout outcomes are required")
        rates = {}
        for group, data in outcomes.items():
            assigned, converted = data.get("assigned"), data.get("converted")
            if any(not isinstance(n, int) or isinstance(n, bool) for n in (assigned, converted)):
                raise ValueError("Assigned and converted outcomes must be integers")
            if assigned < 0 or converted < 0 or converted > assigned:
                raise ValueError("Conversions must be bounded by assigned recipients")
            rates[group] = converted / assigned if assigned else None
        result = {
            "rates": rates,
            "winner": None,
            "requires_approval": True,
            "denominator": "intention to treat: all assigned recipients, including delivery failures",
            "incremental_profit": None,
            "caveats": [
                "No automatic rollout or early stopping.",
                "Normal-approximation intervals are descriptive and unreliable for sparse outcomes.",
                "Profit and ROI require independently supplied costs and margins.",
            ],
        }
        if any(outcomes[g]["assigned"] < min_sample for g in self.groups):
            return {**result, "status": "insufficient_sample"}
        control, variant, holdout = (rates[g] for g in self.groups)
        se = sqrt(
            control * (1 - control) / outcomes["control"]["assigned"]
            + variant * (1 - variant) / outcomes["variant"]["assigned"]
        )
        difference = variant - control
        result.update(
            {
                "variant_minus_control": difference,
                "approx_95pct_interval": [difference - 1.96 * se, difference + 1.96 * se],
                "variant_minus_holdout": variant - holdout,
            }
        )
        if not window_closed:
            return {**result, "status": "awaiting_frozen_window"}
        if not randomization_verified:
            return {**result, "status": "unverified_randomization"}
            # Require non-sparse groups before making a candidate decision.
        if any(
            min(outcomes[g]["converted"], outcomes[g]["assigned"] - outcomes[g]["converted"]) < 10
            for g in self.groups
        ):
            return {**result, "status": "sparse_outcomes"}
        result["winner"] = (
            "variant"
            if difference - 1.96 * se > 0
            else "control"
            if difference + 1.96 * se < 0
            else None
        )
        return {
            **result,
            "status": "review_candidate" if result["winner"] else "inconclusive",
            "incremental_conversion_estimate": variant - holdout,
        }
