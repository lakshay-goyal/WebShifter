"""Stable experiment allocation and conservative conversion-rate comparisons."""

from __future__ import annotations

import hashlib
import math
from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

Arm = Literal["holdout", "control", "variant"]


@dataclass(frozen=True)
class ExperimentObservation:
    customer_id: str
    arm: Arm
    converted: bool
    revenue: Decimal = Decimal(0)
    contribution: Decimal | None = None


class ExperimentService:
    """Keep assignment independent of iteration order and of other tenants."""

    def __init__(self, minimum_per_arm: int = 100, holdout_fraction: float = 0.1):
        if minimum_per_arm < 2 or not 0 <= holdout_fraction < 1:
            raise ValueError("Invalid experiment sample size or holdout fraction")
        self.minimum_per_arm = minimum_per_arm
        self.holdout_fraction = holdout_fraction

    def assign(self, tenant_id: str, experiment_id: str, customer_id: str) -> Arm:
        if not all((tenant_id, experiment_id, customer_id)):
            raise ValueError("Experiment assignment requires tenant, experiment and customer IDs")
        material = f"{len(tenant_id)}:{tenant_id}{len(experiment_id)}:{experiment_id}{customer_id}"
        bucket = int.from_bytes(hashlib.sha256(material.encode()).digest()[:8], "big") / 2**64
        if bucket < self.holdout_fraction:
            return "holdout"
        return (
            "control"
            if bucket < self.holdout_fraction + (1 - self.holdout_fraction) / 2
            else "variant"
        )

    @staticmethod
    def _interval(conversions: int, size: int) -> tuple[float, float] | None:
        if not size:
            return None
        z = 1.959963984540054
        p = conversions / size
        denominator = 1 + z * z / size
        center = (p + z * z / (2 * size)) / denominator
        half = z * math.sqrt(p * (1 - p) / size + z * z / (4 * size * size)) / denominator
        return max(0, center - half), min(1, center + half)

    def evaluate(
        self, observations: list[ExperimentObservation], *, window_closed: bool = False
    ) -> dict:
        unique: dict[str, ExperimentObservation] = {}
        for observation in observations:
            if observation.arm not in {"holdout", "control", "variant"}:
                raise ValueError("Unknown experiment arm")
            if observation.customer_id in unique and unique[observation.customer_id] != observation:
                raise ValueError("Conflicting observations for one experiment customer")
            if observation.revenue < 0:
                raise ValueError("Experiment revenue cannot be negative")
            unique[observation.customer_id] = observation
        arms: dict[str, dict] = {}
        for arm in ("holdout", "control", "variant"):
            records = [record for record in unique.values() if record.arm == arm]
            conversions = sum(record.converted for record in records)
            contribution = (
                sum((record.contribution for record in records), Decimal(0))
                if records and all(record.contribution is not None for record in records)
                else None
            )
            arms[arm] = {
                "participants": len(records),
                "conversions": conversions,
                "conversion_rate": conversions / len(records) if records else None,
                "conversion_interval_95": self._interval(conversions, len(records)),
                "revenue": str(sum((record.revenue for record in records), Decimal(0))),
                "contribution": str(contribution) if contribution is not None else None,
            }
        enough = all(
            arms[arm]["participants"] >= self.minimum_per_arm for arm in ("control", "variant")
        )
        winner = None
        if window_closed and enough:
            control, variant = (
                arms["control"]["conversion_interval_95"],
                arms["variant"]["conversion_interval_95"],
            )
            if variant[0] > control[1]:
                winner = "variant"
            elif control[0] > variant[1]:
                winner = "control"
        before, after = arms["control"]["conversion_rate"], arms["variant"]["conversion_rate"]
        holdout = arms["holdout"]
        increment = None
        if window_closed and enough and holdout["participants"] >= self.minimum_per_arm:
            active = [record for record in unique.values() if record.arm != "holdout"]
            active_per_customer = sum((record.revenue for record in active), Decimal(0)) / len(
                active
            )
            holdout_per_customer = Decimal(holdout["revenue"]) / holdout["participants"]
            increment = str((active_per_customer - holdout_per_customer) * len(active))
        return {
            "arms": arms,
            "minimum_per_arm": self.minimum_per_arm,
            "window_closed": window_closed,
            "enough_samples": enough,
            "winner": winner,
            "relative_conversion_uplift": (after - before) / before
            if before and after is not None
            else None,
            "estimated_incremental_revenue": increment,
            "limitations": [
                "Declare the primary metric, allocation, observation window and stopping rule before launch.",
                "Winner uses non-overlapping Wilson 95% conversion intervals after the window closes; no automatic rollout.",
                "Revenue/contribution differences are descriptive; no revenue significance test is performed.",
                "Incremental revenue is a randomized-holdout estimate, not a guaranteed causal effect; contamination and imbalance require review.",
            ],
        }
