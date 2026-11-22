"""Regression coverage for experiment assignment and statistics."""

from datetime import UTC, datetime, timedelta

import pytest

from whatsapp_agent_premium.campaigns.experiment_assignment_and_statistics import (
    ExperimentAssignmentAndStatisticsService,
)
from whatsapp_agent_premium.data_models.time_windows import TimeWindow

NOW = datetime(2026, 11, 22, 12, tzinfo=UTC)

WINDOW = TimeWindow(start=NOW - timedelta(days=7), end=NOW)


def test_experiments_stable_tenant_specific_and_no_premature_winner():
    service = ExperimentAssignmentAndStatisticsService()
    assigned = [
        service.assign_contact_to_experiment_group("tenant", "experiment", str(i))
        for i in range(100)
    ]
    assert assigned == [
        service.assign_contact_to_experiment_group("tenant", "experiment", str(i))
        for i in range(100)
    ]
    assert set(assigned) == {"control", "variant", "holdout"}
    assert assigned != [
        service.assign_contact_to_experiment_group("other", "experiment", str(i))
        for i in range(100)
    ]
    report = service.evaluate_control_variant_and_holdout_results(
        {
            "control": {"assigned": 10, "converted": 3},
            "variant": {"assigned": 10, "converted": 9},
            "holdout": {"assigned": 10, "converted": 1},
        },
        min_sample=100,
    )
    assert report["winner"] is None
    assert report["status"] == "insufficient_sample"


def test_experiment_plan_disallows_duplicate_audience():
    with pytest.raises(ValueError):
        ExperimentAssignmentAndStatisticsService().create_frozen_experiment_assignment_plan(
            "tenant", "test", ["c", "c"]
        )


def test_completed_experiment_never_auto_promotes():
    result = (
        ExperimentAssignmentAndStatisticsService().evaluate_control_variant_and_holdout_results(
            {
                "control": {"assigned": 1000, "converted": 100},
                "variant": {"assigned": 1000, "converted": 200},
                "holdout": {"assigned": 1000, "converted": 80},
            },
            window_closed=True,
            randomization_verified=True,
        )
    )
    assert result["winner"] == "variant"
    assert result["requires_approval"] is True
