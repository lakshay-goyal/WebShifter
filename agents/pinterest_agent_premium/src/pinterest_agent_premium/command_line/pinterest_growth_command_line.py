"""Local trusted-operator CLI. No public HTTP service or dashboard is installed."""

import argparse
import json
from datetime import UTC, datetime
from pathlib import Path

from ..application_factories.pinterest_growth_application_factory import (
    PinterestGrowthApplicationFactory,
)
from ..domain_models.growth_configuration_models import PinterestGrowthConfiguration
from ..feature_services.creative_experiment_review_service import (
    CreativeExperimentPlan,
    CreativeExperimentReviewService,
)


def parse_timezone_aware_datetime(value: str) -> datetime:
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.utcoffset() is None:
        raise argparse.ArgumentTypeError("Include timezone offset or Z")
    return parsed


def main(argv=None):
    parser = argparse.ArgumentParser(
        description="Pinterest premium growth reviews and individually approved publication"
    )
    parser.add_argument("--config", type=Path, default=Path("examples/config.json"))
    parser.add_argument(
        "--now", type=parse_timezone_aware_datetime, help="Fixed clock for offline examples only"
    )
    commands = parser.add_subparsers(dest="command", required=True)
    review = commands.add_parser("review")
    review.add_argument("--cadence", choices=("daily", "weekly", "monthly"), required=True)
    commands.add_parser("drafts")
    commands.add_parser("jobs")
    approve = commands.add_parser(
        "approve-pin", help="Select exactly one draft and freeze its schedule"
    )
    approve.add_argument("draft_id")
    approve.add_argument("--actor", required=True)
    approve.add_argument("--publish-at", required=True, type=parse_timezone_aware_datetime)
    approve.add_argument("--expires-at", required=True, type=parse_timezone_aware_datetime)
    worker = commands.add_parser("worker")
    worker.add_argument("--limit", type=int, default=20)
    reconcile = commands.add_parser("reconcile-accepted")
    reconcile.add_argument("job_id")
    reconcile.add_argument("--pin-id", required=True)
    reconcile.add_argument("--actor", required=True)
    experiment = commands.add_parser("evaluate-experiment")
    experiment.add_argument("--plan", type=Path, required=True)
    experiment.add_argument("--observations", type=Path, required=True)
    args = parser.parse_args(argv)
    try:
        config = PinterestGrowthConfiguration.load_from_json_file(args.config.resolve())
        if config.live_publication_enabled and args.now:
            raise ValueError("Fixed example clock is forbidden for live publication")
        now = args.now or datetime.now(UTC)
        if args.command == "evaluate-experiment":
            plan = CreativeExperimentPlan.model_validate_json(args.plan.read_text())
            if plan.tenant_id != config.tenant_id:
                raise ValueError("Experiment belongs to another tenant")
            output = CreativeExperimentReviewService().review_experiment_observations(
                plan, now, json.loads(args.observations.read_text())
            )
        else:
            app = PinterestGrowthApplicationFactory(config).build_growth_application()
            if args.command == "review":
                result = app.reviews.run_growth_review(args.cadence, args.now)
                output = {
                    "artifact_directory": result["artifact_directory"],
                    "report": result["report"],
                }
            elif args.command == "drafts":
                output = [
                    item.model_dump(mode="json")
                    for item in app.records.list_pin_drafts(config.tenant_id)
                ]
            elif args.command == "jobs":
                output = app.records.list_publishing_jobs(config.tenant_id)
            elif args.command == "approve-pin":
                output = {
                    "job_id": app.approvals.approve_and_schedule_selected_pin(
                        args.draft_id, args.actor, args.publish_at, args.expires_at, now
                    )
                }
            elif args.command == "worker":
                output = app.publishing.publish_due_selected_pins(now, args.limit)
            elif args.command == "reconcile-accepted":
                app.records.reconcile_uncertain_job(
                    config.tenant_id, args.job_id, args.pin_id, args.actor
                )
                output = {"status": "accepted_publication_reconciled"}
        print(json.dumps(output, indent=2, ensure_ascii=False))
    except (ValueError, OSError) as error:
        parser.exit(2, f"Pinterest premium operation failed: {error}\n")
