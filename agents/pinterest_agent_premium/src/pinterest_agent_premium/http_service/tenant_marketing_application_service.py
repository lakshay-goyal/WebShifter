"""Expose existing premium use cases, preserving approvals, source refresh and tenant boundaries."""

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


class TenantMarketingApplicationService:
    MODE = "premium"
    COMMANDS = {
        "review",
        "approve-pin",
        "worker",
        "reconcile-accepted",
        "evaluate-experiment",
        "pause",
        "resume",
    }

    def __init__(self, binding, store):
        self.binding = binding
        self.store = store
        self.config = PinterestGrowthConfiguration.load_from_json_file(binding.configuration_path)
        if self.config.tenant_id != binding.tenant_id:
            raise ValueError("Configuration tenant mismatch")
        self.app = PinterestGrowthApplicationFactory(self.config).build_growth_application()

    def validate_command(self, command, payload):
        import re

        if command not in self.COMMANDS or set(payload) - {
            "actor",
            "identifier",
            "publish_at",
            "expires_at",
            "cadence",
            "limit",
            "plan",
            "observations",
        }:
            raise ValueError("Unsupported command fields")
        if (
            not isinstance(payload.get("actor"), str)
            or not payload["actor"].strip()
            or len(payload["actor"]) > 120
        ):
            raise ValueError("Named operator required")
        if "observations" in payload and not isinstance(payload["observations"], dict):
            raise ValueError("Observation evidence must be an object")
        if command in {"approve-pin", "reconcile-accepted"} and not re.fullmatch(
            r"[A-Za-z0-9_-]{1,100}", str(payload.get("identifier", ""))
        ):
            raise ValueError("Select a draft/job")
        if command == "review" and payload.get("cadence") not in {"daily", "weekly", "monthly"}:
            raise ValueError("Choose cadence")
        if command == "worker" and (
            type(payload.get("limit", 20)) is not int or not 1 <= payload.get("limit", 20) <= 100
        ):
            raise ValueError("Invalid batch size")
        if command in {"approve-pin", "reconcile-accepted"}:
            if command == "approve-pin":
                for key in ("publish_at", "expires_at"):
                    value = datetime.fromisoformat(str(payload.get(key, "")).replace("Z", "+00:00"))
                    if value.utcoffset() is None:
                        raise ValueError("Use UTC timestamps")
            elif not str(payload.get("observations", {}).get("provider_pin_id", "")).isdigit():
                raise ValueError("Confirmed provider pin needed")

    def execute_command(self, command, payload):
        now = datetime.now(UTC)
        if command not in {"pause", "resume"}:
            self.refresh_verified_plugin_settings()
        if command in {"pause", "resume"}:
            self.store.set_value("paused", command == "pause")
            return {"paused": command == "pause"}
        if self.store.get_value("paused", False):
            raise ValueError("Tenant paused")
        if command == "review":
            result = self.app.reviews.run_growth_review(payload["cadence"])
            report = result["report"]
            report_id = Path(result["artifact_directory"]).name
            self.store.set_value("latest_report", report)
            directory = Path(result["artifact_directory"])
            files = {
                file.name: file.read_text()
                for file in directory.iterdir()
                if file.is_file() and file.suffix in {".json", ".md", ".svg"}
            }
            self.store.set_value("handoff_files", files)
            self.store.set_value("report:" + report_id, report)
            reports = self.store.get_value("reports", [])
            self.store.set_value(
                "reports",
                (
                    [
                        {
                            "id": report_id,
                            "cadence": report["cadence"],
                            "period_start": report["period_start"],
                            "period_end": report["period_end"],
                        }
                    ]
                    + [r for r in reports if r["id"] != report_id]
                )[:24],
            )
            return {"report": report, "report_id": report_id}
        if command == "approve-pin":
            return {
                "job_id": self.app.approvals.approve_and_schedule_selected_pin(
                    payload["identifier"],
                    payload["actor"],
                    datetime.fromisoformat(payload["publish_at"].replace("Z", "+00:00")),
                    datetime.fromisoformat(payload["expires_at"].replace("Z", "+00:00")),
                    now,
                )
            }
        if command == "worker":
            return {
                "jobs": self.app.publishing.publish_due_selected_pins(now, payload.get("limit", 20))
            }
        if command == "reconcile-accepted":
            self.app.records.reconcile_uncertain_job(
                self.binding.tenant_id,
                payload["identifier"],
                str(payload["observations"]["provider_pin_id"]),
                payload["actor"],
            )
            return {"status": "reconciled"}
        plan = CreativeExperimentPlan.model_validate(payload.get("plan", {}))
        if plan.tenant_id != self.binding.tenant_id:
            raise ValueError("Experiment tenant mismatch")
        return CreativeExperimentReviewService().review_experiment_observations(
            plan, now, payload.get("observations", {})
        )

    def refresh_verified_plugin_settings(self):
        if self.config.source_provider not in {
            "boilerplate_http",
            "boilerplate_pinterest_reporting",
        }:
            return
        from ..infrastructure_adapters.authenticated_boilerplate_snapshot_source import (
            AuthenticatedBoilerplateSnapshotReader,
        )

        value = AuthenticatedBoilerplateSnapshotReader(self.config.source_options).read_snapshot(
            self.binding.tenant_id
        )
        mapping = value.get("board_ids_by_category", {})
        self.config = PinterestGrowthConfiguration.model_validate(
            {**self.config.model_dump(), "board_ids_by_category": mapping}
        )
        self.app = PinterestGrowthApplicationFactory(self.config).build_growth_application()

    def read_dashboard(self):
        drafts = [
            d.model_dump(mode="json")
            for d in self.app.records.list_pin_drafts(self.binding.tenant_id)
        ]
        return {
            "protocol": "pinterest-agent-bridge-v1",
            "mode": self.MODE,
            "tenant_id": self.binding.tenant_id,
            "paused": self.store.get_value("paused", False),
            "publication_mode": "live" if self.config.live_publication_enabled else "dry_run",
            "commands": sorted(self.COMMANDS),
            "latest_report": self.store.get_value("latest_report"),
            "reports": self.store.get_value("reports", []),
            "handoff_files": self.store.get_value("handoff_files", {}),
            "drafts": drafts,
            "jobs": self.app.records.list_publishing_jobs(self.binding.tenant_id),
            "operations": self.store.command_status(),
        }
