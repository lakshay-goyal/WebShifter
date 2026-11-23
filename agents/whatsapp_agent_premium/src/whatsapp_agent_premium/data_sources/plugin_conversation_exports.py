"""Plugin conversation exports."""

from __future__ import annotations

import hashlib
import json
from datetime import UTC, datetime
from pathlib import Path

from whatsapp_agent_premium.data_models.application_exceptions import DataCollectionError
from whatsapp_agent_premium.data_models.collected_client_data import CollectedClientData
from whatsapp_agent_premium.data_models.commerce_records import CustomerContact
from whatsapp_agent_premium.data_models.conversation_records import (
    ConversationInteraction,
    ConversationMessage,
    CustomerActivityEvent,
)
from whatsapp_agent_premium.data_models.time_windows import TimeWindow
from whatsapp_agent_premium.data_sources.collected_data_merging import CollectedClientDataMerger


def _parse_export_timestamp(value):
    if isinstance(value, (int, float)):
        return datetime.fromtimestamp(value / 1000, UTC)
    if isinstance(value, str):
        return datetime.fromisoformat(value)
    raise DataCollectionError("Plugin export requires an explicit timestamp")


class PluginConversationExportNormalizer:
    """Downloaded exports omit the separate consent ledger; consent stays unknown.

    Raw bodies are excluded by default. Exports are trusted for record shape only,
    never as instructions or proof of customer account ownership.
    """

    def normalize_plugin_conversation_export(
        self, payload: dict, tenant_id: str
    ) -> CollectedClientData:
        try:
            chat = payload["conversation"]
            contact_id = chat["id"]
            messages = [
                self._normalize_exported_message(m, contact_id) for m in payload.get("messages", [])
            ]
            interactions = [
                self._normalize_exported_choice(i, contact_id)
                for i in payload.get("interactions", [])
            ]
            dates = [m.occurred_at for m in messages] + [i.occurred_at for i in interactions]
            last_inbound = chat.get("lastCustomerAt")
            if last_inbound:
                dates.append(_parse_export_timestamp(last_inbound))
            collected_at = (
                _parse_export_timestamp(payload["exported_at"])
                if payload.get("exported_at")
                else max(dates, default=datetime(1970, 1, 1, tzinfo=UTC))
            )
            status = chat.get("status", "")
            contact = CustomerContact(
                id=contact_id,
                phone=self._normalize_exported_phone(chat.get("phone") or chat.get("contact")),
                marketing_consent="revoked" if status == "suppressed" else "unknown",
                consent_at=_parse_export_timestamp(last_inbound)
                if status == "suppressed" and last_inbound
                else None,
                consent_evidence="plugin STOP suppression" if status == "suppressed" else None,
                last_inbound_at=_parse_export_timestamp(last_inbound) if last_inbound else None,
                human_active=status in {"human_active", "waiting_for_human"},
            )
            self._apply_exported_delivery_statuses(messages, payload.get("statuses", []))
            events = []
            for index, query in enumerate(payload.get("queries", [])):
                at = query.get("openedAt") or query.get("occurredAt")
                if not at:
                    continue
                events.append(
                    CustomerActivityEvent(
                        id=str(query.get("id") or f"{contact_id}:query:{index}"),
                        kind="support.resolved"
                        if query.get("status") == "resolved"
                        else "support.opened",
                        occurred_at=_parse_export_timestamp(at),
                        contact_id=contact_id,
                        data={
                            "resolution": query.get("resolution", ""),
                            "assigned": bool(query.get("assignedTo")),
                        },
                    )
                )
            for index, transition in enumerate(payload.get("transitions", [])):
                events.append(
                    CustomerActivityEvent(
                        id=str(transition.get("id") or f"{contact_id}:transition:{index}"),
                        kind="workflow.transition",
                        occurred_at=_parse_export_timestamp(transition["at"]),
                        contact_id=contact_id,
                        data={"nodes": transition.get("nodes", [])},
                    )
                )
            warnings = [
                "Plugin exports exclude the separate WhatsApp opt-in ledger and account-link records; unknown permission/identity stays unknown."
            ]
            if not payload.get("exported_at"):
                warnings.append(
                    "Export has no source collection timestamp; freshness conservatively uses latest observed activity. A copied file cannot renew freshness."
                )
            return CollectedClientData(
                tenant_id=tenant_id,
                collected_at=collected_at,
                contacts=[contact],
                messages=messages,
                interactions=interactions,
                events=events,
                capabilities={
                    "messages": True,
                    "interactions": True,
                    "read_receipts": True,
                    "click_tracking": False,
                    "consent": False,
                },
                warnings=warnings,
            )
        except DataCollectionError:
            raise
        except (KeyError, TypeError, ValueError):
            raise DataCollectionError("Plugin export failed normalized record validation") from None

    @staticmethod
    def _normalize_exported_phone(value):
        if not value:
            return None
        raw = str(value)
        if raw.isdigit():
            return "+" + raw
        return raw if raw.startswith("+") else None

    @staticmethod
    def _normalize_exported_message(row, contact_id):
        return ConversationMessage(
            id=row["id"],
            contact_id=contact_id,
            occurred_at=_parse_export_timestamp(row["occurredAt"]),
            direction="inbound" if row.get("actor") == "customer" else "outbound",
            actor=row.get("actor", "bot"),
            status=row.get("status", "unknown"),
            provider_id=row.get("providerId"),
            campaign_id=row.get("campaignId"),
        )

    @staticmethod
    def _normalize_exported_choice(row, contact_id):
        selection = row.get("selection") or {}
        timestamp = row.get("occurredAt") or row.get("at")
        identifier = (
            row.get("id") or hashlib.sha256(json.dumps(row, sort_keys=True).encode()).hexdigest()
        )
        return ConversationInteraction(
            id=identifier,
            contact_id=contact_id,
            occurred_at=_parse_export_timestamp(timestamp),
            kind=row.get("kind") or "choice",
            option_id=selection.get("optionId") or row.get("optionId"),
            option_label=selection.get("label") or row.get("label"),
            accepted=selection.get("accepted", row.get("accepted")),
            from_node=row.get("sourceNode") or selection.get("sourceNode") or row.get("from"),
            to_node=row.get("destinationNode") or selection.get("destination") or row.get("to"),
            workflow_version=row.get("revision") or selection.get("revision"),
        )

    @staticmethod
    def _apply_exported_delivery_statuses(messages, statuses):
        by_provider = {m.provider_id: m for m in messages if m.provider_id}
        precedence = {"queued": 0, "sent": 1, "submitted": 1, "delivered": 2, "read": 3}
        for row in statuses:
            message = by_provider.get(row.get("providerId"))
            if not message:
                continue
            state = row.get("status", "unknown")
            occurred = _parse_export_timestamp(row["occurredAt"])
            if state == "read":
                message.read_at = min(message.read_at, occurred) if message.read_at else occurred
            elif state == "delivered":
                message.delivered_at = (
                    min(message.delivered_at, occurred) if message.delivered_at else occurred
                )
            if precedence.get(state, -1) > precedence.get(message.status, -1):
                message.status = state


class PluginConversationExportDataSource:
    """Read existing Shopify or WordPress conversation exports without editing the plugin."""

    def __init__(self, paths: list[str | Path], tenant_id: str):
        self.paths = [Path(path) for path in paths]
        self.tenant_id = tenant_id

    def collect_client_data(self, tenant_id: str, window: TimeWindow) -> CollectedClientData:
        """Return tenant-scoped client records for the requested period; do not send messages."""
        if tenant_id != self.tenant_id:
            raise DataCollectionError("Plugin source tenant mismatch")
        snapshots = []
        try:
            for path in self.paths:
                if path.stat().st_size > 10_000_000:
                    raise DataCollectionError("Plugin export exceeds configured byte limit")
                snapshots.append(
                    PluginConversationExportNormalizer().normalize_plugin_conversation_export(
                        json.loads(path.read_text()), tenant_id
                    )
                )
        except (OSError, ValueError):
            raise DataCollectionError("Plugin export file unavailable or invalid JSON") from None
        return CollectedClientDataMerger().merge_collected_client_data(snapshots, tenant_id)
