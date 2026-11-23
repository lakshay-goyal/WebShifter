"""Expose setup/handoff and individual launch approval without granting new permissions."""

import json
from datetime import UTC, datetime
from pathlib import Path

from ..application_factories.pinterest_launch_application_factory import (
    PinterestLaunchApplicationFactory,
)
from ..domain_models.pinterest_configuration_models import PinterestLaunchConfiguration


class TenantMarketingApplicationService:
    MODE = "launch"
    COMMANDS = {"prepare", "approve-pin", "publish-pin", "reconcile-accepted", "pause", "resume"}

    def __init__(self, binding, store):
        self.binding = binding
        self.store = store
        self.config = PinterestLaunchConfiguration.load_from_json_file(binding.configuration_path)
        if self.config.merchant.tenant_id != binding.tenant_id:
            raise ValueError("Configuration tenant mismatch")
        self.app = PinterestLaunchApplicationFactory(self.config).build_application()

    def validate_command(self, command, payload):
        import re

        if command not in self.COMMANDS or set(payload) - {
            "actor",
            "identifier",
            "publish_at",
            "expires_at",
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
        if command in {"approve-pin", "publish-pin", "reconcile-accepted"} and not re.fullmatch(
            r"[a-f0-9]{24}", str(payload.get("identifier", ""))
        ):
            raise ValueError("Select a known Pin")
        if command == "approve-pin":
            for key in ("publish_at", "expires_at"):
                value = datetime.fromisoformat(str(payload.get(key, "")).replace("Z", "+00:00"))
                if value.utcoffset() is None:
                    raise ValueError("Use UTC timestamps")
        if command == "reconcile-accepted" and (
            not str(payload.get("observations", {}).get("provider_pin_id", "")).isdigit()
            or not payload.get("observations", {}).get("evidence_reference")
        ):
            raise ValueError("Verified receipt evidence required")

    def execute_command(self, command, payload):
        now = datetime.now(UTC)
        if command not in {"pause", "resume"}:
            self.refresh_verified_plugin_settings()
        if command in {"pause", "resume"}:
            self.store.set_value("paused", command == "pause")
            return {"paused": command == "pause"}
        if self.store.get_value("paused", False):
            raise ValueError("Tenant paused")
        if command == "prepare":
            result = self.app.launch_workflow.prepare_launch_handoff(now)
            report = result["result"].model_dump(mode="json")
            root = Path(result["handoff_directory"])
            files = {
                str(file.relative_to(root)): file.read_text()
                for file in root.rglob("*")
                if file.is_file() and file.suffix in {".json", ".svg", ".csv", ".md"}
            }
            self.store.set_value("latest_report", report)
            self.store.set_value("handoff_files", files)
            return {"report": report, "handoff_files": files}
        if command == "approve-pin":
            return self.app.publication_service.approve_individually_selected_pin(
                payload["identifier"],
                payload["actor"],
                datetime.fromisoformat(payload["publish_at"].replace("Z", "+00:00")),
                datetime.fromisoformat(payload["expires_at"].replace("Z", "+00:00")),
                now,
            ).model_dump(mode="json")
        if command == "publish-pin":
            return self.app.publication_service.publish_due_selected_pin(
                payload["identifier"], now
            ).model_dump(mode="json")
        self.app.publication_repository.reconcile_uncertain_publication(
            self.binding.tenant_id,
            payload["identifier"],
            str(payload["observations"]["provider_pin_id"]),
            str(payload["observations"]["evidence_reference"]),
        )
        return {"status": "reconciled"}

    def refresh_verified_plugin_settings(self):
        if self.config.catalog_reader != "boilerplate_http":
            return
        from ..domain_models.merchant_catalog_models import MerchantProfile
        from ..infrastructure_adapters.authenticated_boilerplate_snapshot_source import (
            AuthenticatedBoilerplateSnapshotReader,
        )

        value = AuthenticatedBoilerplateSnapshotReader(self.config.source_options).read_snapshot(
            self.binding.tenant_id
        )
        merchant = MerchantProfile.model_validate(
            {
                **self.config.merchant.model_dump(),
                "board_ids_by_category": value.get(
                    "board_ids_by_category", self.config.merchant.board_ids_by_category
                ),
                "setup_evidence": value.get(
                    "launch_setup_evidence", self.config.merchant.setup_evidence
                ),
            }
        )
        self.config = PinterestLaunchConfiguration.model_validate(
            {**self.config.model_dump(), "merchant": merchant}
        )
        self.app = PinterestLaunchApplicationFactory(self.config).build_application()

    def read_dashboard(self):
        report = self.store.get_value("latest_report")
        drafts = (report or {}).get("pin_drafts", [])
        jobs = []
        for draft in drafts:
            record = self.app.publication_repository.read_publication_status(
                self.binding.tenant_id, draft["pin_id"]
            )
            jobs.append(
                {
                    "pin_id": draft["pin_id"],
                    "state": record["state"],
                    "approval": json.loads(record["approval_json"])
                    if record["approval_json"]
                    else None,
                    "outcome": json.loads(record["outcome_json"])
                    if record["outcome_json"]
                    else None,
                }
            )
        return {
            "protocol": "pinterest-agent-bridge-v1",
            "mode": self.MODE,
            "tenant_id": self.binding.tenant_id,
            "paused": self.store.get_value("paused", False),
            "publication_mode": self.config.publication_mode,
            "commands": sorted(self.COMMANDS),
            "latest_report": report,
            "drafts": drafts,
            "jobs": jobs,
            "handoff_files": self.store.get_value("handoff_files", {}),
            "operations": self.store.command_status(),
        }
