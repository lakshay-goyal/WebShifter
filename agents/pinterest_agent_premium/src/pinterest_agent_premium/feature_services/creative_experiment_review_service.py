"""Descriptive experiment evidence; never claim causality from organic observations."""

from datetime import datetime

from pydantic import Field, model_validator

from ..domain_models.marketing_evidence_models import EvidenceModel


class CreativeExperimentPlan(EvidenceModel):
    experiment_id: str
    tenant_id: str
    control_draft_id: str
    variant_draft_id: str
    starts_at: datetime
    ends_at: datetime
    minimum_impressions_per_variant: int = Field(default=1000, ge=1)

    @model_validator(mode="after")
    def validate_distinct_variants_and_window(self):
        if self.control_draft_id == self.variant_draft_id:
            raise ValueError("Experiment variants must differ")
        if (
            self.starts_at.utcoffset() is None
            or self.ends_at.utcoffset() is None
            or self.starts_at >= self.ends_at
        ):
            raise ValueError("Experiment requires an increasing timezone-aware window")
        return self


class CreativeExperimentReviewService:
    def review_experiment_observations(
        self, plan: CreativeExperimentPlan, now: datetime, observations: dict
    ) -> dict:
        if set(observations) != {plan.control_draft_id, plan.variant_draft_id}:
            raise ValueError("Observations must match both frozen experiment variants")
        ready = now >= plan.ends_at
        rates = {}
        for draft_id, values in observations.items():
            impressions, clicks = values["impressions"], values["outbound_clicks"]
            if impressions < 0 or clicks < 0 or clicks > impressions:
                raise ValueError("Invalid experiment counts")
            ready = ready and impressions >= plan.minimum_impressions_per_variant
            rates[draft_id] = clicks / impressions if impressions else None
        return {
            "experiment_id": plan.experiment_id,
            "observation_window_closed": now >= plan.ends_at,
            "minimum_sample_reached": ready,
            "observed_click_rates": rates,
            "winner": None,
            "recommendation": "Review descriptive rates after the window and minimum sample. No randomized allocation or statistical significance is established; no automatic promotion.",
        }
