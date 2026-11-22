"""Thin command-line entrypoint. Every publication approval names exactly one Pin."""

import argparse
import json
import sys
from datetime import UTC, datetime
from pathlib import Path

from pinterest_agent.application_factories.pinterest_launch_application_factory import (
    PinterestLaunchApplicationFactory,
)
from pinterest_agent.domain_models.pinterest_configuration_models import (
    PinterestLaunchConfiguration,
)


def parse_timezone_aware_datetime(value: str) -> datetime:
    result = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if result.tzinfo is None:
        raise argparse.ArgumentTypeError("Timestamp must include a timezone")
    return result


def build_command_parser():
    parser = argparse.ArgumentParser(description="Prepare and hand off Pinterest commerce launch")
    parser.add_argument("--config", type=Path, required=True)
    parser.add_argument(
        "--now",
        type=parse_timezone_aware_datetime,
        help="Offline fixture clock only; live publication always uses actual UTC",
    )
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser(
        "prepare", help="Run LangGraph and export the handoff bundle; never publishes"
    )
    approve = commands.add_parser(
        "approve-pin", help="Approve one individually selected exact draft"
    )
    approve.add_argument("pin_id")
    approve.add_argument("--selected-by", required=True)
    approve.add_argument("--scheduled-at", required=True, type=parse_timezone_aware_datetime)
    approve.add_argument("--expires-at", required=True, type=parse_timezone_aware_datetime)
    publish = commands.add_parser(
        "publish-pin", help="Submit one due selected Pin in configured mode"
    )
    publish.add_argument("pin_id")
    status = commands.add_parser("pin-status")
    status.add_argument("pin_id")
    reconcile = commands.add_parser(
        "reconcile-pin", help="Record an independently verified uncertain result"
    )
    reconcile.add_argument("pin_id")
    reconcile.add_argument("--provider-pin-id", required=True)
    reconcile.add_argument("--evidence-reference", required=True)
    return parser


def main(argv=None):
    parser = build_command_parser()
    args = parser.parse_args(argv)
    try:
        config = PinterestLaunchConfiguration.load_from_json_file(args.config)
        if config.publication_mode == "live" and args.now:
            raise ValueError("Fixture clock overrides are forbidden in live mode")
        now = args.now or datetime.now(UTC)
        app = PinterestLaunchApplicationFactory(config).build_application()
        tenant = config.merchant.tenant_id
        if args.command == "prepare":
            state = app.launch_workflow.prepare_launch_handoff(now)
            output = {
                "handoff_directory": state["handoff_directory"],
                "draft_pin_ids": [item.pin_id for item in state["result"].pin_drafts],
                "blocking_findings": sum(
                    item.severity == "blocking" for item in state["result"].findings
                ),
                "published": False,
            }
        elif args.command == "approve-pin":
            output = app.publication_service.approve_individually_selected_pin(
                args.pin_id, args.selected_by, args.scheduled_at, args.expires_at, now
            ).model_dump(mode="json")
        elif args.command == "publish-pin":
            output = app.publication_service.publish_due_selected_pin(args.pin_id, now).model_dump()
        elif args.command == "pin-status":
            output = app.publication_repository.read_publication_status(tenant, args.pin_id)
        else:
            app.publication_repository.reconcile_uncertain_publication(
                tenant, args.pin_id, args.provider_pin_id, args.evidence_reference
            )
            output = app.publication_repository.read_publication_status(tenant, args.pin_id)
        print(json.dumps(output, indent=2))
        if output.get("status") in ("rejected", "uncertain", "rate_limited"):
            return 1
        return 0
    except (ValueError, OSError, KeyError) as error:
        print(f"Pinterest launch failed: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
