"""Platform plugin contracts, persisted tenant preferences and minimized feedback."""

from __future__ import annotations

import hashlib
import json
from datetime import UTC, datetime
from typing import Any, ClassVar

from .config import ServiceConfig
from .domain import Analysis, InsightBundle, TenantConfig
from .ports import ApplicationRepository
from .reporting_delivery import OperationalReportProjection


class PreferenceConflict(ValueError):
    """The operator edited an outdated settings revision."""


class TenantPreferenceService:
    """Only client-owned policy/brand fields may change through platform dashboards."""

    fields: ClassVar[frozenset[str]] = frozenset(
        {
            "name",
            "timezone",
            "sender",
            "reply_to",
            "postal_address",
            "store_url",
            "unsubscribe_url",
            "preferences_url",
            "report_recipients",
            "reasoner",
            "composer",
            "provider",
            "model",
            "live_sending",
            "daily_cap",
            "weekly_cap",
            "quiet_start",
            "quiet_end",
            "freshness_hours",
            "attribution_days",
            "history_days",
            "retention_days",
            "monthly_ai_call_limit",
            "sending_cost_per_email",
            "management_cost_per_week",
            "approved_facts",
        }
    )

    def __init__(self, config: ServiceConfig, repository: ApplicationRepository):
        self.config, self.repository = config, repository

    def tenant(self, tenant_id: str) -> TenantConfig:
        base = self.config.tenant(tenant_id).model_dump(mode="json")
        stored = self.repository.get(tenant_id, "tenant_preferences", "active")
        if stored:
            values = stored.get("values", {})
            if not set(values) <= self.fields:
                raise ValueError("stored preferences contain an unsupported field")
            base.update(values)
        return TenantConfig.model_validate(base)

    def read(self, tenant_id: str) -> dict[str, Any]:
        settings = self.tenant(tenant_id).model_dump(mode="json", include=self.fields)
        digest = hashlib.sha256(json.dumps(settings, sort_keys=True).encode()).hexdigest()
        return {"settings": settings, "revision": digest}

    def update(
        self,
        tenant_id: str,
        changes: dict[str, Any],
        expected_revision: str,
        actor: str = "platform operator",
    ) -> dict[str, Any]:
        if not changes or not set(changes) <= self.fields:
            raise ValueError("settings must contain only supported client-owned fields")
        now = datetime.now(UTC)
        with self.repository.lease(tenant_id, "preferences-lease", now) as acquired:
            if not acquired:
                raise PreferenceConflict("settings are being edited")
            previous = self.read(tenant_id)
            if not expected_revision or previous["revision"] != expected_revision:
                raise PreferenceConflict("settings changed; reload before saving")
            payload = self.tenant(tenant_id).model_dump(mode="json")
            payload.update(changes)
            candidate = TenantConfig.model_validate(payload)
            self._validate(candidate, changes)
            safe = candidate.model_dump(mode="json", include=self.fields)
            self.repository.put(tenant_id, "tenant_preferences", "active", {"values": safe})
            self.repository.audit(
                tenant_id,
                "premium.preferences_updated",
                {
                    "fields": sorted(changes),
                    "actor": actor,
                },
            )
            return self.read(tenant_id)

    def _validate(self, candidate: TenantConfig, changes: dict[str, Any]) -> None:
        from .delivery import BrandedEmailRenderer, RecipientLinkBuilder

        if len(candidate.name) > 200 or any(char in candidate.name for char in "\r\n"):
            raise ValueError("invalid store name")
        if candidate.reasoner not in {"offline", "openai"} or candidate.composer not in {
            "offline",
            "openai",
        }:
            raise ValueError("unsupported AI implementation")
        if candidate.provider not in {"dry_run", "resend"}:
            raise ValueError("unsupported delivery implementation")
        if len(candidate.model) > 100 or not candidate.model.strip():
            raise ValueError("invalid model identifier")
        if len(candidate.approved_facts) > 200 or any(
            len(key) > 200 or len(value) > 4000 for key, value in candidate.approved_facts.items()
        ):
            raise ValueError("approved facts exceed the configured size contract")
        if len(candidate.report_recipients) > 20:
            raise ValueError("at most twenty report recipients are supported")
        for recipient in candidate.report_recipients:
            BrandedEmailRenderer._mailbox(recipient)
        for key in {"sender", "reply_to"} & set(changes):
            if getattr(candidate, key):
                BrandedEmailRenderer._mailbox(getattr(candidate, key))
        for key in {"store_url", "unsubscribe_url", "preferences_url"} & set(changes):
            value = getattr(candidate, key)
            RecipientLinkBuilder.https_url(value)
            if key != "store_url" and value.count("{token}") != 1:
                raise ValueError("preference links require one token placeholder")


class ReportAccessProjector:
    def project(self, report: dict[str, Any], *, operator: bool) -> dict[str, Any]:
        result = {key: value for key, value in report.items() if key != "artifacts"}
        if operator:
            return result
        analysis, insights = OperationalReportProjection().project(
            Analysis.model_validate(report["analysis"]),
            InsightBundle.model_validate(report["insights"]),
        )
        values = analysis.model_dump(mode="json")
        values["segments"] = [
            {
                "name": segment.name,
                "description": segment.description,
                "customer_count": len(segment.customer_ids),
            }
            for segment in analysis.segments
        ]
        result.update(analysis=values, insights=insights.model_dump(mode="json"))
        return result


class PremiumDashboardService:
    def __init__(self, repository: ApplicationRepository):
        self.repository = repository

    def operations(self, tenant_id: str) -> dict[str, Any]:
        rows = self.repository.outbox(tenant_id)
        drafts = self.repository.list(tenant_id, "draft")
        state = self.repository.get(tenant_id, "integration_state", "active") or {}
        return {
            "outbox": {
                status: sum(row["status"] == status for row in rows)
                for status in {row["status"] for row in rows}
            },
            "drafts": len(drafts),
            "pending_approvals": sum(item["status"] == "draft" for item in drafts),
            "ai_usage": self.repository.list(tenant_id, "ai_budget"),
            "paused": bool(state.get("paused")),
            "erased": bool(self.repository.get(tenant_id, "tenant_erased", "active")),
        }

    def dashboard(self, tenant_id: str, *, operator: bool) -> dict[str, Any]:
        reports = sorted(
            self.repository.list(tenant_id, "report"),
            key=lambda value: value["analysis"]["period"]["end"],
            reverse=True,
        )
        campaigns = self.repository.list(tenant_id, "draft")
        experiments = self.repository.list(tenant_id, "experiment")
        return {
            "operations": self.operations(tenant_id),
            "reports": [
                {
                    "id": item["id"],
                    "cadence": item["cadence"],
                    "period": item["analysis"]["period"],
                    "metrics": item["analysis"]["metrics"],
                }
                for item in reports[:100]
            ],
            "campaigns": [
                {
                    "id": item["id"],
                    "status": item["status"],
                    "kind": item["brief"]["kind"],
                    **({"subject": item["content"]["subject"]} if operator else {}),
                    "audience_size": len(item["customer_ids"]),
                    "scheduled_at": item["scheduled_at"],
                }
                for item in campaigns[-100:]
            ],
            "experiments": [
                {
                    "experiment_id": item["experiment_id"],
                    "status": item.get("status"),
                    "draft_ids": item.get("draft_ids", {}),
                }
                for item in experiments[-100:]
            ]
            if operator
            else [],
            "latest_report": ReportAccessProjector().project(reports[0], operator=operator)
            if reports
            else None,
        }


class PremiumFeedbackService:
    """Only accepted premium receipts and their correlated feedback leave the agent."""

    maximum_records = 10000

    def __init__(self, repository: ApplicationRepository):
        self.repository = repository

    def snapshot(self, tenant_id: str) -> dict[str, Any]:
        accepted = {
            row["id"] for row in self.repository.outbox(tenant_id) if row["status"] == "accepted"
        }
        messages = [
            item for item in self.repository.list(tenant_id, "message") if item["id"] in accepted
        ]
        events = [
            item
            for item in self.repository.list(tenant_id, "event")
            if item.get("message_id") in accepted and item.get("source") == "resend"
        ]
        suppressions = [
            {"customer_id": identifier, "reason": item["reason"]}
            for identifier, item in self.repository.list_items(tenant_id, "suppression")
        ]
        if len(messages) + len(events) + len(suppressions) > self.maximum_records:
            raise ValueError("sync state exceeds the bounded feed; reduce retained history")
        result = {"suppressions": suppressions, "messages": messages, "events": events}
        if len(json.dumps(result)) > 20 * 1024 * 1024:
            raise ValueError("sync state exceeds twenty MiB")
        return result


class PremiumIntegrationLifecycle:
    def __init__(self, repository: ApplicationRepository, preferences: TenantPreferenceService):
        self.repository, self.preferences = repository, preferences

    def pause(self, tenant_id: str, reason: str) -> dict[str, str]:
        self.repository.put(
            tenant_id,
            "integration_state",
            "active",
            {"paused": True, "reason": reason[:200], "at": datetime.now(UTC).isoformat()},
        )
        return {"status": "paused"}

    def resume(self, tenant_id: str, confirm: str) -> dict[str, str]:
        if confirm != tenant_id or self.repository.get(tenant_id, "tenant_erased", "active"):
            raise ValueError("cannot resume this tenant")
        current = self.preferences.read(tenant_id)
        self.preferences.update(
            tenant_id, {"live_sending": False}, current["revision"], "explicit platform resume"
        )
        self.repository.put(
            tenant_id,
            "integration_state",
            "active",
            {"paused": False, "at": datetime.now(UTC).isoformat()},
        )
        # An explicit new approval is required even if sending was already disabled.
        for draft in self.repository.list(tenant_id, "draft"):
            if draft["status"] in {"approved", "queued"}:
                draft["status"] = "draft"
                self.repository.put(tenant_id, "draft", draft["id"], draft)
        return {"status": "resumed", "live_sending": "disabled"}
