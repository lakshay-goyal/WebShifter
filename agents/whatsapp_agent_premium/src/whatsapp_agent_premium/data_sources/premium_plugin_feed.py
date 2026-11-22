"""Read the versioned, credential-free Shopify/WordPress Premium plugin feed."""

from __future__ import annotations

from datetime import datetime

import httpx

from whatsapp_agent_premium.data_models.application_exceptions import (
    ConfigurationError,
    DataCollectionError,
)
from whatsapp_agent_premium.data_models.collected_client_data import CollectedClientData
from whatsapp_agent_premium.data_models.commerce_records import CustomerContact
from whatsapp_agent_premium.data_sources.authenticated_http_reads import (
    AuthenticatedReadOnlyHttpClient,
    validate_public_https_source_url,
)
from whatsapp_agent_premium.data_sources.collected_data_merging import CollectedClientDataMerger
from whatsapp_agent_premium.data_sources.plugin_conversation_exports import (
    PluginConversationExportNormalizer,
    _parse_export_timestamp,
)


class PremiumPluginFeedDataSource:
    """Collect every feed page before interpreting permission or publishing a snapshot.

    Plugin feeds contain an allowlist of runtime record fields, not provider secrets
    or message bodies. The separate consent ledger and authenticated account-code
    links are authoritative; an exported phone alone grants neither permission.
    """

    def __init__(
        self,
        url: str,
        token: str,
        account_key: str,
        max_pages: int = 1000,
        client: httpx.Client | None = None,
    ):
        self.url = validate_public_https_source_url(url)
        if len(token) < 32 or not account_key or not 1 <= max_pages <= 1000:
            raise ConfigurationError(
                "Plugin feed requires a strong token, account binding and bounded pages"
            )
        self.token, self.account_key, self.max_pages = token, account_key, max_pages
        self.http = AuthenticatedReadOnlyHttpClient(client)

    def collect_client_data(self, tenant_id, window) -> CollectedClientData:
        records, products, orders, dates = [], [], [], []
        commerce_coverage = set()
        cursor, seen = None, set()
        for _ in range(self.max_pages):
            params = {
                "tenant_id": tenant_id,
                "start": window.start.isoformat(),
                "end": window.end.isoformat(),
            }
            if cursor:
                params["cursor"] = cursor
            page = self.http.request_read_only_json_response(
                "GET", self.url, params=params, headers={"Authorization": f"Bearer {self.token}"}
            )
            try:
                if (
                    page["version"] != 1
                    or page["tenant_id"] != tenant_id
                    or page["account_key"] != self.account_key
                ):
                    raise ValueError("binding")
                date = datetime.fromisoformat(page["collected_at"])
                if date.tzinfo is None:
                    raise ValueError("timestamp")
                for key in ("records", "products", "orders"):
                    if not isinstance(page[key], list) or len(page[key]) > 100:
                        raise ValueError("page size")
                coverage = page.get("commerce_available", False)
                if not isinstance(coverage, bool):
                    raise TypeError("coverage")
                commerce_coverage.add(coverage)
                if len(commerce_coverage) > 1:
                    raise ValueError("commerce connection changed")
                dates.append(date)
                records.extend(page["records"])
                products.extend(page["products"])
                orders.extend(page["orders"])
                cursor = page["next_cursor"]
                if cursor is None:
                    return self._normalize_complete_feed(
                        tenant_id,
                        records,
                        products,
                        orders,
                        min(dates),
                        commerce_coverage == {True},
                    )
                import re

                if (
                    not isinstance(cursor, str)
                    or not re.fullmatch(r"\d{1,2}:\d{1,7}", cursor)
                    or cursor in seen
                ):
                    raise ValueError("cursor")
                seen.add(cursor)
            except (KeyError, TypeError, ValueError):
                raise DataCollectionError(
                    "Premium plugin feed failed binding or record validation"
                ) from None
        raise DataCollectionError("Plugin feed page limit reached; refusing incomplete evidence")

    def _normalize_complete_feed(
        self, tenant_id, records, products, orders, collected_at, commerce_available
    ):
        chats, related, seen_records = {}, {}, set()
        for row in records:
            if not isinstance(row, dict) or not isinstance(row.get("value"), dict):
                raise DataCollectionError("Invalid plugin evidence record")
            if not all(isinstance(row.get(key), str) for key in ("id", "kind", "parent")):
                raise DataCollectionError("Plugin evidence needs stable record identifiers")
            if row["id"] in seen_records:
                raise DataCollectionError("Duplicate evidence during pagination; retry collection")
            seen_records.add(row["id"])
            if row["kind"] not in {
                "conversation",
                "consent",
                "message",
                "status",
                "interaction",
                "query",
                "transition",
            }:
                raise DataCollectionError("Unknown plugin evidence kind")
            kind, value = row["kind"], row["value"]
            if kind == "conversation":
                if value.get("account") == self.account_key:
                    chats[row["id"]] = value
            else:
                related.setdefault(row["parent"], {}).setdefault(kind, []).append(value)
        snapshots = []
        normalizer = PluginConversationExportNormalizer()
        for contact_id, chat in chats.items():
            history = related.get(contact_id, {})
            payload = {
                "conversation": chat,
                "exported_at": collected_at.isoformat(),
                **{
                    key: history.get(kind, [])
                    for key, kind in [
                        ("messages", "message"),
                        ("statuses", "status"),
                        ("interactions", "interaction"),
                        ("queries", "query"),
                        ("transitions", "transition"),
                    ]
                },
            }
            snapshot = normalizer.normalize_plugin_conversation_export(payload, tenant_id)
            contact = snapshot.contacts[0].model_dump()
            consent_rows = history.get("consent", [])
            if len(consent_rows) > 1:
                raise DataCollectionError(
                    "Duplicate consent records; collection changed during pagination"
                )
            consent = consent_rows[0] if consent_rows else {}
            if (
                chat.get("status") != "suppressed"
                and consent.get("account") == self.account_key
                and consent.get("evidence")
                and consent.get("at")
            ):
                contact.update(
                    marketing_consent="granted" if consent.get("optedIn") is True else "revoked",
                    consent_at=_parse_export_timestamp(consent["at"]),
                    consent_evidence=consent["evidence"],
                )
            if chat.get("verified_customer_id"):
                contact.update(
                    customer_id=str(chat["verified_customer_id"]), identity_verified=True
                )
            contact["country"] = chat.get("country")
            snapshot.contacts = [CustomerContact.model_validate(contact)]
            snapshot.warnings = []
            snapshots.append(snapshot)
        snapshots.append(
            CollectedClientData(
                tenant_id=tenant_id, collected_at=collected_at, products=products, orders=orders
            )
        )
        result = CollectedClientDataMerger().merge_collected_client_data(snapshots, tenant_id)
        result.capabilities.update(
            consent=True,
            messages=True,
            interactions=True,
            click_tracking=False,
            orders=commerce_available,
            products=commerce_available,
        )
        result.warnings.append(
            "Plugin feed includes retained history only; pages are not a transaction-isolated database snapshot. Missing receipts, costs and checkout events stay unavailable."
        )
        return result
