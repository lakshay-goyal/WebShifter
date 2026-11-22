"""Command line interface."""

from __future__ import annotations

import argparse
import json
import logging
import sys
from datetime import datetime
from pathlib import Path

from whatsapp_agent_premium.application.settings_models import PremiumApplicationSettings
from whatsapp_agent_premium.data_models.application_exceptions import PremiumServiceError
from whatsapp_agent_premium.data_models.marketing_campaign_records import (
    OutboundMarketingCampaign,
)
from whatsapp_agent_premium.data_models.time_windows import TimeWindow, get_current_utc_time
from whatsapp_agent_premium.scheduling.reporting_periods import CompletedReportingPeriodCalculator


class WhatsAppPremiumCommandLine:
    """Translate operator commands and cron invocations into named client operations."""

    def build_command_line_parser(self):
        """Describe supported commands and their accepted options without running any operation."""
        parser = argparse.ArgumentParser(description="WhatsApp Agent Premium")
        parser.add_argument("--config", default="examples/config.json")
        parser.add_argument("--tenant", default="demo")
        commands = parser.add_subparsers(dest="command", required=True)
        demo = commands.add_parser("demo", help="Run a wholly synthetic offline scenario")
        demo.add_argument("--output", default="var/demo")
        review = commands.add_parser("review")
        review.add_argument("--cadence", choices=["daily", "weekly", "monthly"], required=True)
        review.add_argument("--start")
        review.add_argument("--end")
        dispatch = commands.add_parser("dispatch")
        dispatch.add_argument("--limit", type=int, default=100)
        for name in ("reconcile", "status", "propose", "cleanup"):
            commands.add_parser(name)
        draft = commands.add_parser("draft")
        draft.add_argument("file")
        approve = commands.add_parser("approve")
        approve.add_argument("campaign_id")
        approve.add_argument("--digest", required=True)
        approve.add_argument("--reviewer", required=True)
        cancel = commands.add_parser("cancel")
        cancel.add_argument("campaign_id")
        deliver = commands.add_parser("deliver-report")
        deliver.add_argument("report_id")
        recover = commands.add_parser("recover-job")
        recover.add_argument("job_id")
        serve = commands.add_parser("serve")
        serve.add_argument("--host", default="127.0.0.1")
        serve.add_argument("--port", type=int, default=8080)
        commands.add_parser("check-database")
        return parser

    def execute_requested_command(self, args):
        """Dispatch one parsed operator command to the relevant client service."""
        if args.command == "demo":
            from whatsapp_agent_premium.demo.offline_demo_runner import OfflinePremiumServiceDemo

            return OfflinePremiumServiceDemo().run_offline_premium_service_demo(args.output)
        from whatsapp_agent_premium.application.application_factory import (
            ClientAutomationApplicationFactory,
        )

        config = PremiumApplicationSettings.load_from_json_file(args.config)
        factory = ClientAutomationApplicationFactory(config)
        if args.command == "serve":
            import uvicorn

            from whatsapp_agent_premium.api.api_application import create_whatsapp_premium_api

            uvicorn.run(create_whatsapp_premium_api(factory), host=args.host, port=args.port)
            return {"status": "stopped"}
        ids = [t.id for t in config.tenants] if args.tenant == "all" else [args.tenant]
        results = {}
        errors = False
        for tenant_id in ids:
            try:
                runtime = factory.build_client_automation_service(tenant_id)
                now = get_current_utc_time()
                if args.command == "review":
                    window = CompletedReportingPeriodCalculator().calculate_previous_completed_reporting_period(
                        args.cadence, now, runtime.tenant.timezone
                    )
                    if bool(args.start) != bool(args.end):
                        raise ValueError("Supply both --start and --end")
                    if args.start:
                        window = TimeWindow(
                            start=datetime.fromisoformat(args.start),
                            end=datetime.fromisoformat(args.end),
                        )
                    if window.end > now:
                        raise ValueError("Report window cannot end in the future")
                    report = runtime.generate_client_performance_report(args.cadence, window, now)
                    result = {
                        "report_id": report.id,
                        "paths": runtime.publisher.publish_performance_report_files(report),
                    }
                elif args.command == "dispatch":
                    if not 1 <= args.limit <= 1000:
                        raise ValueError("Dispatch limit must be 1–1000")
                    result = runtime.campaigns.dispatch_due_approved_campaign_messages(
                        now, args.limit
                    )
                elif args.command == "reconcile":
                    result = runtime.events.reconcile_pending_delivery_receipts(now)
                elif args.command == "status":
                    result = {
                        kind: factory.repository.list_tenant_records(tenant_id, kind)
                        for kind in ("job", "outbox", "ai_usage", "runtime")
                    }
                elif args.command == "propose":
                    result = runtime.propose_customer_journey_campaigns(now)
                elif args.command == "cleanup":
                    result = runtime.remove_expired_client_history(now)
                elif args.command == "draft":
                    result = runtime.campaigns.create_campaign_draft(
                        OutboundMarketingCampaign.model_validate_json(Path(args.file).read_text()),
                        now,
                    )
                elif args.command == "approve":
                    result = runtime.campaigns.approve_reviewed_campaign(
                        args.campaign_id, args.digest, args.reviewer, now
                    )
                elif args.command == "cancel":
                    runtime.campaigns.cancel_campaign_and_pending_messages(args.campaign_id)
                    result = {"status": "cancelled"}
                elif args.command == "deliver-report":
                    result = runtime.deliver_saved_performance_report(args.report_id)
                elif args.command == "recover-job":
                    factory.repository.record_scheduled_job_outcome(
                        tenant_id, args.job_id, "failed"
                    )
                    factory.telemetry.record_audit_event(
                        tenant_id, "job.recovered", run_id=args.job_id
                    )
                    result = {"status": "retry_enabled", "job_id": args.job_id}
                elif args.command == "check-database":
                    factory.repository.list_tenant_records(tenant_id, "health")
                    result = {"status": "query_succeeded", "backend": config.database}
                results[tenant_id] = result
            except PremiumServiceError as exc:
                results[tenant_id] = {"error": exc.code, "detail": str(exc)}
                errors = True
        if errors:
            print(json.dumps(results, indent=2, default=str))
            raise SystemExit(1)
        return results

    def run_command_line(self, argv=None):
        """Parse command arguments, execute the requested operation and render a JSON result."""
        try:
            args = self.build_command_line_parser().parse_args(argv)
            result = self.execute_requested_command(args)
            print(json.dumps(result, indent=2, default=str))
        except (PremiumServiceError, ValueError) as exc:
            print(
                json.dumps({"error": getattr(exc, "code", "invalid_input"), "detail": str(exc)}),
                file=sys.stderr,
            )
            raise SystemExit(1) from None


def start_whatsapp_premium_command_line():
    from dotenv import load_dotenv

    load_dotenv(Path.cwd() / ".env")
    logging.basicConfig(level=logging.WARNING)
    WhatsAppPremiumCommandLine().run_command_line()
