"""Expose setup/handoff and individual launch approval without granting new permissions."""

import hashlib
import json
import logging
import re
from datetime import UTC, datetime, timedelta
from pathlib import Path

from ..application_factories.pinterest_launch_application_factory import (
    PinterestLaunchApplicationFactory,
)
from ..domain_models.pinterest_configuration_models import PinterestLaunchConfiguration
from ..feature_services.product_change_reconciliation_service import PRODUCT_EVENT_TYPES
from ..observability.structured_json_logging import log_event

LOGGER = logging.getLogger("pinterest_agent.service")
PIN_IDENTIFIER = re.compile(r"[a-f0-9]{24}")
PRODUCT_IDENTIFIER = re.compile(r"[A-Za-z0-9_-]{1,100}")
EVENT_IDENTIFIER = re.compile(r"[A-Za-z0-9_.:-]{8,120}")


def parse_utc(value) -> datetime:
    result = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    if result.utcoffset() is None:
        raise ValueError("Use UTC timestamps")
    return result


class TenantMarketingApplicationService:
    MODE = "launch"
    COMMANDS = {
        "prepare",
        "approve-pin",
        "publish-pin",
        "reconcile-accepted",
        "pause",
        "resume",
        "enable-scheduler",
        "disable-scheduler",
        "apply-live-action",
    }
    SCHEDULER_STALE_AFTER = timedelta(minutes=15)

    def __init__(self, binding, store, factory_options: dict | None = None):
        self.binding = binding
        self.store = store
        self.factory_options = dict(factory_options or {})
        self.config = PinterestLaunchConfiguration.load_from_json_file(binding.configuration_path)
        if self.config.merchant.tenant_id != binding.tenant_id:
            raise ValueError("Configuration tenant mismatch")
        if "snapshot_reader" not in self.factory_options and (
            self.config.catalog_reader == "boilerplate_http"
        ):
            from ..infrastructure_adapters.authenticated_boilerplate_snapshot_source import (
                AuthenticatedBoilerplateSnapshotReader,
            )

            self.factory_options["snapshot_reader"] = AuthenticatedBoilerplateSnapshotReader(
                self.config.source_options
            )
        self._app = None

    @property
    def app(self):
        if self._app is None:
            self._app = PinterestLaunchApplicationFactory(
                self.config, **self.factory_options
            ).build_application()
        return self._app

    # Commands ---------------------------------------------------------------------------

    def validate_command(self, command, payload):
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
        if command in {
            "approve-pin",
            "publish-pin",
            "reconcile-accepted",
            "apply-live-action",
        } and not PIN_IDENTIFIER.fullmatch(str(payload.get("identifier", ""))):
            raise ValueError("Select a known Pin")
        if command == "approve-pin":
            for key in ("publish_at", "expires_at"):
                parse_utc(payload.get(key, ""))
        if command == "reconcile-accepted" and (
            not str(payload.get("observations", {}).get("provider_pin_id", "")).isdigit()
            or not payload.get("observations", {}).get("evidence_reference")
        ):
            raise ValueError("Verified receipt evidence required")

    def execute_command(self, command, payload):
        now = datetime.now(UTC)
        if command in {"pause", "resume"}:
            self.store.set_value("paused", command == "pause")
            return {"paused": command == "pause"}
        if command in {"enable-scheduler", "disable-scheduler"}:
            value = {
                "enabled": command == "enable-scheduler",
                "actor": payload["actor"],
                "changed_at": now.isoformat(),
            }
            self.store.set_value("scheduler", value)
            return value
        self.refresh_verified_plugin_settings()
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
            report_id = self.save_report(report)
            return {"report": report, "report_id": report_id, "handoff_files": files}
        if command == "approve-pin":
            return self.app.publication_service.approve_individually_selected_pin(
                payload["identifier"],
                payload["actor"],
                parse_utc(payload["publish_at"]),
                parse_utc(payload["expires_at"]),
                now,
            ).model_dump(mode="json")
        if command == "publish-pin":
            return self.app.publication_service.publish_due_selected_pin(
                payload["identifier"], now
            ).model_dump(mode="json")
        if command == "apply-live-action":
            return self.app.publication_service.apply_live_pin_action(
                payload["identifier"], now
            ).model_dump(mode="json")
        self.app.publication_repository.reconcile_uncertain_publication(
            self.binding.tenant_id,
            payload["identifier"],
            str(payload["observations"]["provider_pin_id"]),
            str(payload["observations"]["evidence_reference"]),
        )
        return {"status": "reconciled"}

    def save_report(self, report: dict) -> str:
        """Persist a launch report so the plugins' View Report never 404s."""
        report_id = hashlib.sha256(json.dumps(report, sort_keys=True).encode()).hexdigest()[:20]
        self.store.set_value("report:" + report_id, report)
        index = [item for item in self.store.get_value("reports", []) if item["id"] != report_id]
        index.insert(
            0,
            {
                "id": report_id,
                "cadence": "launch",
                "period_start": report.get("generated_at"),
                "period_end": report.get("generated_at"),
                "pin_drafts": len(report.get("pin_drafts", [])),
            },
        )
        for stale in index[20:]:
            self.store.set_value("report:" + stale["id"], None)
        self.store.set_value("reports", index[:20])
        return report_id

    def refresh_verified_plugin_settings(self):
        if self.config.catalog_reader != "boilerplate_http":
            return
        from ..domain_models.merchant_catalog_models import MerchantProfile

        value = self.factory_options["snapshot_reader"].read_snapshot(self.binding.tenant_id)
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
        self._app = None  # Rebuilt lazily with the same cached snapshot reader.

    # Scheduler, events, OAuth -----------------------------------------------------------

    def scheduler_settings(self) -> dict:
        return self.store.get_value("scheduler", {"enabled": False})

    def run_scheduler_cycle(self, now: datetime | None = None, trigger: str = "loop") -> dict:
        now = now or datetime.now(UTC)
        summary = {"tenant_id": self.binding.tenant_id, "trigger": trigger, "at": now.isoformat()}
        summary["product_events"] = self.process_pending_product_events(now)
        paused = self.store.get_value("paused", False)
        if paused:
            summary["publications"] = {"status": "paused"}
        elif not self.scheduler_settings().get("enabled"):
            summary["publications"] = {"status": "scheduling_not_enabled"}
        else:
            try:
                self.refresh_verified_plugin_settings()
                summary["publications"] = self.app.scheduler_service.run_due_publications(now)
            except (ValueError, OSError) as error:
                summary["publications"] = {"status": "unavailable", "message": str(error)[:200]}
        last = self.store.get_value("analytics_pulled_at")
        if not paused and self.app.scheduler_service.analytics_due(
            parse_utc(last) if last else None, now
        ):
            result = self.app.analytics_service.collect_published_pin_analytics(now)
            if result.get("status") == "complete":
                self.store.set_value("analytics_pulled_at", now.isoformat())
            summary["analytics"] = result
        self.store.set_value("scheduler_heartbeat", {"at": now.isoformat(), "trigger": trigger})
        log_event(LOGGER, "scheduler_cycle", **summary)
        return summary

    def validate_product_event(self, payload: dict) -> dict:
        if not isinstance(payload, dict) or set(payload) - {
            "event_id",
            "type",
            "product_ids",
            "occurred_at",
            "source",
        }:
            raise ValueError("Unsupported product event fields")
        if not EVENT_IDENTIFIER.fullmatch(str(payload.get("event_id", ""))):
            raise ValueError("Product event requires a stable event_id")
        if payload.get("type") not in PRODUCT_EVENT_TYPES:
            raise ValueError("Unsupported product event type")
        product_ids = payload.get("product_ids")
        if (
            not isinstance(product_ids, list)
            or not 1 <= len(product_ids) <= 250
            or not all(PRODUCT_IDENTIFIER.fullmatch(str(item)) for item in product_ids)
        ):
            raise ValueError("Product event requires 1-250 canonical product IDs")
        if payload.get("occurred_at"):
            parse_utc(payload["occurred_at"])
        return {
            "type": payload["type"],
            "product_ids": sorted({str(item) for item in product_ids}),
            "occurred_at": payload.get("occurred_at"),
            "source": str(payload.get("source", ""))[:40],
        }

    def accept_product_event(self, payload: dict) -> dict:
        event = self.validate_product_event(payload)
        accepted = self.store.enqueue_product_event(
            payload["event_id"], event, datetime.now(UTC).isoformat()
        )
        return {"accepted": accepted, "duplicate": not accepted, "event_id": payload["event_id"]}

    def process_pending_product_events(self, now: datetime) -> list[dict]:
        self.store.release_stuck_product_events((now - timedelta(minutes=10)).isoformat())
        processed = []
        for event in self.store.claim_pending_product_events():
            try:
                result = self.app.product_change_service.reconcile_product_event(event, now)
                state = "processed"
            except (ValueError, OSError) as error:
                result, state = {"message": str(error)[:200]}, "failed"
            self.store.finish_product_event(event["event_id"], state, result, now.isoformat())
            processed.append({"event_id": event["event_id"], "state": state, **result})
        return processed

    def install_oauth_grant(self, payload: dict) -> dict:
        provider = self.app.token_provider
        grant = payload.get("grant")
        if grant == "authorization_code":
            return provider.exchange_authorization_code(
                str(payload.get("code", "")), str(payload.get("redirect_uri", ""))
            )
        if grant == "tokens":
            expires_in = payload.get("expires_in")
            refresh_in = payload.get("refresh_token_expires_in")
            for value in (expires_in, refresh_in):
                if value is not None and (not isinstance(value, int) or not 0 < value < 10**9):
                    raise ValueError("Token lifetimes must be positive integers (seconds)")
            return provider.install_tokens(
                str(payload.get("access_token", "")),
                payload.get("refresh_token"),
                expires_in,
                refresh_in,
                payload.get("scope"),
            )
        raise ValueError("Choose grant authorization_code or tokens")

    # Reads ------------------------------------------------------------------------------

    def read_token_health(self) -> dict:
        try:
            return self.app.token_provider.read_token_health()
        except (ValueError, OSError) as error:
            return {"source": "unknown", "status": "unavailable", "message": str(error)[:200]}

    def read_analytics(self) -> dict:
        summary = self.app.analytics_repository.read_analytics_summary(self.binding.tenant_id)
        return {
            **summary,
            "tenant_id": self.binding.tenant_id,
            "last_pull_completed_at": self.store.get_value("analytics_pulled_at"),
        }

    def read_events(self, after: int, limit: int) -> dict:
        return self.app.analytics_repository.read_events(self.binding.tenant_id, after, limit)

    def check_health(self, now: datetime | None = None) -> dict:
        now = now or datetime.now(UTC)
        self.store.check_writable()
        self.app.publication_repository.check_writable()
        heartbeat = self.store.get_value("scheduler_heartbeat")
        heartbeat_at = parse_utc(heartbeat["at"]) if heartbeat else None
        scheduler_enabled = bool(self.scheduler_settings().get("enabled"))
        return {
            "database": "writable",
            "publication_mode": self.config.publication_mode,
            "token_status": self.read_token_health().get("status"),
            "scheduler_enabled": scheduler_enabled,
            "scheduler_heartbeat_age_seconds": int((now - heartbeat_at).total_seconds())
            if heartbeat_at
            else None,
            "scheduler_status": "never_ran"
            if heartbeat_at is None
            else ("stale" if now - heartbeat_at > self.SCHEDULER_STALE_AFTER else "ok"),
        }

    def read_dashboard(self):
        report = self.store.get_value("latest_report")
        drafts = (report or {}).get("pin_drafts", [])
        repository = self.app.publication_repository
        jobs = []
        for draft in drafts:
            record = repository.read_publication_status(self.binding.tenant_id, draft["pin_id"])
            jobs.append(
                {
                    "pin_id": draft["pin_id"],
                    "title": draft.get("title"),
                    "creative_variant": draft.get("creative_variant", "source"),
                    "state": record["state"],
                    "attempt_count": record["attempt_count"],
                    "next_attempt_at": record["next_attempt_at"],
                    "approval": json.loads(record["approval_json"])
                    if record["approval_json"]
                    else None,
                    "outcome": json.loads(record["outcome_json"])
                    if record["outcome_json"]
                    else None,
                }
            )
        counts = repository.count_publications_by_state(self.binding.tenant_id)
        now = datetime.now(UTC)
        scheduled = sum(
            1
            for job in jobs
            if job["state"] in ("approved", "rate_limited")
            and job["approval"]
            and parse_utc(job["approval"]["scheduled_at"]) > now
        )
        heartbeat = self.store.get_value("scheduler_heartbeat")
        return {
            "protocol": "pinterest-agent-bridge-v1",
            "mode": self.MODE,
            "tenant_id": self.binding.tenant_id,
            "paused": self.store.get_value("paused", False),
            "publication_mode": self.config.publication_mode,
            "commands": sorted(self.COMMANDS),
            "latest_report": report,
            "reports": self.store.get_value("reports", []),
            "drafts": drafts,
            "jobs": jobs,
            "summary": {
                "drafts": counts.get("draft", 0),
                "scheduled": scheduled,
                "pending": counts.get("approved", 0) + counts.get("rate_limited", 0) - scheduled,
                "rate_limited": counts.get("rate_limited", 0),
                "published": counts.get("published", 0),
                "dry_run": counts.get("dry_run", 0),
                "uncertain": counts.get("uncertain", 0),
                "rejected": counts.get("rejected", 0),
                "expired": counts.get("expired", 0),
                "stale": counts.get("stale", 0),
            },
            "token_health": self.read_token_health(),
            "scheduler": {
                **self.scheduler_settings(),
                "last_heartbeat_at": heartbeat["at"] if heartbeat else None,
            },
            "analytics": self.read_analytics(),
            "live_actions": repository.list_live_pin_actions(
                self.binding.tenant_id, ("pending", "rate_limited", "uncertain")
            ),
            "product_events": self.store.product_event_status(),
            "handoff_files": self.store.get_value("handoff_files", {}),
            "operations": self.store.command_status(),
        }
