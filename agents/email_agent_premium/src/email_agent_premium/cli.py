"""Bounded cron-friendly commands. Feature behavior belongs to application classes."""

from __future__ import annotations

import argparse
import json
import sys
from datetime import UTC, datetime
from pathlib import Path

from .config import ConfigLoader
from .domain import CampaignBrief
from .events import ProviderEventService
from .factories import ApplicationFactory
from .journey_service import JourneyDraftService


class CommandLineApplication:
    def parser(self) -> argparse.ArgumentParser:
        parser = argparse.ArgumentParser(description="Premium ecommerce email intelligence")
        parser.add_argument("--config", default="examples/config.json")
        parser.add_argument("--tenant", default="demo")
        parser.add_argument("--now", help="ISO timestamp for reproducible offline runs")
        commands = parser.add_subparsers(dest="command", required=True)
        review = commands.add_parser("run", help="Run a daily, weekly or monthly review")
        review.add_argument("cadence", choices=["daily", "weekly", "monthly"])
        review.add_argument("--end", help="Explicit end-exclusive timestamp")
        review.add_argument("--email-report", action="store_true")
        worker = commands.add_parser("worker", help="Process approved due campaign emails")
        worker.add_argument("--limit", type=int, default=100)
        commands.add_parser("status", help="Inspect operations without sending")
        commands.add_parser(
            "reconcile", help="Match provider callbacks that arrived before receipts"
        )
        commands.add_parser("retain", help="Apply configured local retention")
        draft = commands.add_parser("draft", help="Compose a reviewable campaign")
        draft.add_argument("--brief", required=True)
        draft.add_argument("--audience", required=True, help="JSON array of tenant customer IDs")
        draft.add_argument("--scheduled-at")
        for command in ("show", "queue", "cancel", "approve"):
            item = commands.add_parser(command)
            item.add_argument("draft_id")
            if command == "approve":
                item.add_argument("--actor", required=True)
        journeys = commands.add_parser("journeys", help="Propose adaptive customer journeys")
        journeys.add_argument("--draft", action="store_true")
        journeys.add_argument("--limit", type=int, default=25)
        report = commands.add_parser(
            "report-send", help="Email a report to configured client contacts"
        )
        report.add_argument("report_id")
        audit = commands.add_parser("sender-audit", help="Read provider sender-domain evidence")
        audit.add_argument("--domain-id", required=True)
        audit.add_argument("--domain", required=True)
        erase = commands.add_parser(
            "privacy-delete", help="Erase one customer's local personal data"
        )
        erase.add_argument("--customer", required=True)
        erase.add_argument(
            "--confirm", required=True, help="Repeat exact customer ID to confirm local erasure"
        )
        experiment = commands.add_parser("experiment-create")
        experiment.add_argument("experiment_id")
        experiment.add_argument("--control", required=True)
        experiment.add_argument("--variant", required=True)
        experiment.add_argument("--audience", required=True)
        experiment.add_argument("--start", required=True)
        experiment.add_argument("--end", required=True)
        for name in ("experiment-queue", "experiment-evaluate"):
            item = commands.add_parser(name)
            item.add_argument("experiment_id")
        serve = commands.add_parser("serve", help="Serve the tenant-scoped CRM API")
        serve.add_argument("--host", default="127.0.0.1")
        serve.add_argument("--port", type=int, default=8787)
        return parser

    @staticmethod
    def timestamp(value: str | None) -> datetime | None:
        if value is None:
            return None
        result = datetime.fromisoformat(value)
        if result.tzinfo is None:
            raise ValueError("timestamps must include a timezone")
        return result

    def execute(self, arguments: list[str] | None = None) -> int:
        args = self.parser().parse_args(arguments)
        try:
            config = ConfigLoader().load(args.config)
            now = self.timestamp(args.now) or datetime.now(UTC)
            if args.command == "serve":
                import uvicorn

                from .api import PremiumAPI

                uvicorn.run(
                    PremiumAPI(config).app, host=args.host, port=args.port, access_log=False
                )
                return 0
            factory = ApplicationFactory(config)
            tenants = config.tenants if args.tenant == "all" else [config.tenant(args.tenant)]
            results, failed = {}, False
            for tenant in tenants:
                try:
                    results[tenant.id] = self.dispatch(factory.build(tenant.id), args, now)
                except Exception as error:  # noqa: BLE001 - isolate tenant failures in cron batches
                    failed = True
                    # Error types identify failures without printing credential-bearing responses.
                    results[tenant.id] = {"status": "failed", "error_type": type(error).__name__}
            print(json.dumps(results, indent=2, default=str))
            return 1 if failed else 0
        except (ValueError, OSError) as error:
            print(
                json.dumps({"status": "invalid_configuration", "error_type": type(error).__name__}),
                file=sys.stderr,
            )
            return 2

    def dispatch(self, app, args, now):
        handlers = {
            "run": self.review,
            "worker": lambda: app.worker.run(now, args.limit),
            "draft": self.draft,
            "show": lambda: app.campaigns.get(args.draft_id).model_dump(mode="json"),
            "approve": lambda: {
                "digest": app.approvals.approve(app.campaigns.get(args.draft_id), args.actor, now)
            },
            "queue": lambda: {"new_messages": app.campaigns.queue(args.draft_id, now)},
            "cancel": lambda: app.campaigns.cancel(args.draft_id) or {"status": "cancelled"},
            "journeys": lambda: JourneyDraftService(app).run(
                now, create_drafts=args.draft, limit=args.limit
            ),
            "status": lambda: self.status(app),
            "reconcile": lambda: {
                "correlated": ProviderEventService(app.repository).reconcile(app.config.id)
            },
            "retain": lambda: app.privacy.retain(app.config.id, now, app.config.retention_days),
            "privacy-delete": self.erase,
            "report-send": self.report_send,
            "sender-audit": self.sender_audit,
            "experiment-create": self.experiment_create,
            "experiment-queue": self.experiment_queue,
            "experiment-evaluate": self.experiment_evaluate,
        }
        handler = handlers[args.command]
        if args.command in {
            "run",
            "draft",
            "privacy-delete",
            "report-send",
            "sender-audit",
            "experiment-create",
            "experiment-queue",
            "experiment-evaluate",
        }:
            return handler(app, args, now)
        return handler()

    def review(self, app, args, now):
        result = app.reviews.run(args.cadence, now, self.timestamp(args.end))
        if args.email_report:
            from .reporting_delivery import ReportEmailService

            result["email"] = ReportEmailService(app.config, app.repository, app.provider).send(
                result["report_id"], now
            )
        return result

    def draft(self, app, args, now):
        brief = CampaignBrief.model_validate_json(Path(args.brief).read_text())
        audience = json.loads(Path(args.audience).read_text())
        draft = app.campaigns.draft(brief, audience, now, self.timestamp(args.scheduled_at))
        return draft.model_dump(mode="json")

    def erase(self, app, args, now):
        if args.customer != args.confirm:
            raise ValueError("confirmation must exactly match customer ID")
        with app.repository.lease(app.config.id, "worker-lease", now) as acquired:
            if not acquired:
                raise ValueError("sending is active; retry privacy operation after worker finishes")
            return app.privacy.erase_customer(app.config.id, args.customer, now)

    def report_send(self, app, args, now):
        from .reporting_delivery import ReportEmailService

        return ReportEmailService(app.config, app.repository, app.provider).send(
            args.report_id, now
        )

    def sender_audit(self, app, args, now):
        from .connectors import SenderDomainAuditor

        return (
            SenderDomainAuditor(
                args.domain_id, key_env=app.config.provider_key_env, expected_domain=args.domain
            )
            .audit(app.config.id)
            .model_dump(mode="json")
        )

    def status(self, app):
        rows = app.repository.outbox(app.config.id)
        return {
            "reports": len(app.repository.list(app.config.id, "report")),
            "drafts": len(app.repository.list(app.config.id, "draft")),
            "outbox": {
                status: sum(row["status"] == status for row in rows)
                for status in {row["status"] for row in rows}
            },
            "ai_usage": app.repository.list(app.config.id, "ai_budget"),
        }

    def experiment_coordinator(self, app):
        from .experiment_coordinator import ExperimentCoordinator

        return ExperimentCoordinator(app.config, app.repository, app.campaigns, app.snapshots)

    def experiment_create(self, app, args, now):
        return self.experiment_coordinator(app).prepare(
            args.experiment_id,
            CampaignBrief.model_validate_json(Path(args.control).read_text()),
            CampaignBrief.model_validate_json(Path(args.variant).read_text()),
            json.loads(Path(args.audience).read_text()),
            self.timestamp(args.start),
            self.timestamp(args.end),
            now,
        )

    def experiment_queue(self, app, args, now):
        return self.experiment_coordinator(app).queue(args.experiment_id, now)

    def experiment_evaluate(self, app, args, now):
        return self.experiment_coordinator(app).evaluate(args.experiment_id, now)


def main() -> None:
    raise SystemExit(CommandLineApplication().execute())


if __name__ == "__main__":
    main()
