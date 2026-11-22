"""Meta webhook event parsing."""

from __future__ import annotations

import hashlib
import re
from datetime import UTC, datetime
from typing import Any

from whatsapp_agent_premium.application.settings_models import ClientTenantSettings
from whatsapp_agent_premium.data_models.application_exceptions import (
    AuthenticationFailedError,
    DataCollectionError,
)
from whatsapp_agent_premium.data_models.conversation_records import CustomerActivityEvent


class MetaWhatsAppWebhookEventParser:
    """Customer/provider phone identifiers remain unverified contact identifiers.

    The caller maps phone numbers to known tenant contacts before suppression and
    stores each event ID uniquely. This parser never links a store customer.
    """

    stop_words = frozenset({"stop", "unsubscribe", "cancel", "end", "quit", "stopall"})

    def parse_meta_webhook_events(
        self, payload: dict, tenant: ClientTenantSettings
    ) -> list[CustomerActivityEvent]:
        if payload.get("object") != "whatsapp_business_account":
            raise DataCollectionError("Unsupported Meta webhook object")
        events = []
        for entry in payload.get("entry", []):
            if str(entry.get("id", "")) != tenant.whatsapp.waba_id:
                raise AuthenticationFailedError("Webhook account does not belong to this tenant")
            for change in entry.get("changes", []):
                value = change.get("value", {})
                field = change.get("field")
                if field == "messages":
                    phone_id = str(value.get("metadata", {}).get("phone_number_id", ""))
                    if phone_id != tenant.whatsapp.phone_number_id:
                        raise AuthenticationFailedError(
                            "Webhook phone does not belong to this tenant"
                        )
                    events.extend(self._parse_inbound_messages(value, tenant.id))
                    events.extend(self._parse_delivery_status_events(value, tenant.id))
                elif field in {"message_template_status_update", "message_template_quality_update"}:
                    timestamp = entry.get("time")
                    if timestamp is None:
                        raise DataCollectionError("Template webhook timestamp is missing")
                    data = {
                        key: value[key]
                        for key in (
                            "event",
                            "message_template_id",
                            "message_template_name",
                            "message_template_language",
                            "new_quality_score",
                        )
                        if key in value
                    }
                    events.append(
                        self._build_normalized_customer_event(
                            tenant.id,
                            "template.status",
                            str(timestamp),
                            str(value.get("message_template_id", "unknown")),
                            data,
                        )
                    )
        return events

    def _parse_inbound_messages(self, value: dict, tenant_id: str) -> list[CustomerActivityEvent]:
        events = []
        for message in value.get("messages", []):
            phone = str(message.get("from", ""))
            provider_id = str(message.get("id", ""))
            timestamp = str(message.get("timestamp", ""))
            if not phone or not provider_id:
                raise DataCollectionError("Incoming WhatsApp message lacks stable identity")
            kind = message.get("type", "unknown")
            data: dict[str, Any] = {"provider_id": provider_id, "phone": phone, "type": kind}
            text = ""
            if kind == "text":
                text = str(message.get("text", {}).get("body", ""))
                data["body_redacted"] = self._redact_inbound_message_text(text)
            elif kind == "interactive":
                interactive = message.get("interactive", {})
                selection = interactive.get("button_reply", interactive.get("list_reply", {}))
                data.update(
                    {
                        "option_id": str(selection.get("id", ""))[:256],
                        "option_label": self._redact_inbound_message_text(
                            str(selection.get("title", ""))
                        )[:256],
                    }
                )
                text = str(selection.get("title", ""))
            elif kind == "button":
                button = message.get("button", {})
                text = str(button.get("text", ""))
                data.update(
                    {
                        "option_id": str(button.get("payload", ""))[:256],
                        "option_label": self._redact_inbound_message_text(text)[:256],
                    }
                )
            else:
                media = message.get(kind, {})
                if isinstance(media, dict):
                    data["media_id"] = str(media.get("id", ""))[:256]
            referral = message.get("referral")
            if isinstance(referral, dict):
                data["referral"] = {
                    key: str(referral[key])[:256]
                    for key in ("source_id", "source_type", "ctwa_clid")
                    if key in referral
                }
            events.append(
                self._build_normalized_customer_event(
                    tenant_id, "message.inbound", timestamp, provider_id, data, phone
                )
            )
            if text.strip().casefold() in self.stop_words:
                events.append(
                    self._build_normalized_customer_event(
                        tenant_id,
                        "contact.opted_out",
                        timestamp,
                        provider_id,
                        {"provider_id": provider_id, "phone": phone},
                        phone,
                    )
                )
        return events

    def _parse_delivery_status_events(
        self, value: dict, tenant_id: str
    ) -> list[CustomerActivityEvent]:
        events = []
        for status in value.get("statuses", []):
            provider_id, state = str(status.get("id", "")), str(status.get("status", ""))
            if not provider_id or state not in {"sent", "delivered", "read", "failed", "deleted"}:
                raise DataCollectionError("Invalid WhatsApp delivery status")
            phone = str(status.get("recipient_id", ""))
            data = {"provider_id": provider_id, "status": state, "phone": phone}
            # Never turn a provider billing/category flag into an invented price.
            pricing = status.get("pricing")
            if isinstance(pricing, dict):
                data["pricing"] = {
                    key: pricing[key]
                    for key in ("billable", "pricing_model", "category")
                    if key in pricing
                }
            events.append(
                self._build_normalized_customer_event(
                    tenant_id,
                    "message.status",
                    str(status.get("timestamp", "")),
                    provider_id + ":" + state,
                    data,
                    phone or None,
                )
            )
        return events

    @staticmethod
    def _build_normalized_customer_event(
        tenant_id: str,
        kind: str,
        timestamp: str,
        identity: str,
        data: dict,
        contact_id: str | None = None,
    ) -> CustomerActivityEvent:
        try:
            occurred_at = datetime.fromtimestamp(int(timestamp), tz=UTC)
        except (ValueError, OverflowError, OSError) as exc:
            raise DataCollectionError("Invalid provider event timestamp") from exc
        identifier = hashlib.sha256(
            f"{tenant_id}:{kind}:{identity}:{timestamp}".encode()
        ).hexdigest()
        return CustomerActivityEvent(
            id=identifier, kind=kind, occurred_at=occurred_at, contact_id=contact_id, data=data
        )

    @staticmethod
    def _redact_inbound_message_text(text: str) -> str:
        text = re.sub(r"(?i)\bLINK\s+\S+", "LINK [REDACTED]", text)
        text = re.sub(r"[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}", "[EMAIL]", text)
        text = re.sub(r"\b\d{4,}\b", "[NUMBER]", text)
        text = re.sub(
            r"(?i)(?:bearer\s+\S+|sk-[\w-]+|https?://\S+[?&](?:token|key)=\S+)", "[SECRET]", text
        )
        return text[:4096]
