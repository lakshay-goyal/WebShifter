"""React to store product/stock/price events without bypassing approval rules.

* Drafts and approved-but-unpublished Pins of a changed product become ``stale`` (their
  approvals were bound to the old product digest) and release their media reservation, so a
  fresh prepare can draft and approve the product again.
* Live Pins are never silently changed: an ``update`` (copy/link) or ``withdraw`` (product
  unavailable) action is queued for an operator. Withdrawal is automatic only when the
  server-owned ``auto_withdraw_unavailable_live_pins`` policy is enabled.
* The current plugin feed is re-read once per event; when it is unreachable, the event's own
  type decides conservatively (any change marks unpublished Pins stale).
"""

from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from pinterest_agent.domain_models.merchant_catalog_models import calculate_record_digest
from pinterest_agent.feature_services.pin_copy_template_catalog import PinCopyTemplateCatalog
from pinterest_agent.infrastructure_adapters.sqlite_pin_publication_repository import (
    STALEABLE_STATES,
    canonical_destination,
)

PRODUCT_EVENT_TYPES = {
    "product.updated",
    "product.out_of_stock",
    "product.price_changed",
    "product.deleted",
}
UNAVAILABLE_EVENT_TYPES = {"product.out_of_stock", "product.deleted"}


class ProductChangeReconciliationService:
    def __init__(
        self, configuration, repository, catalog_reader, catalog_validator, event_recorder=None
    ):
        self.configuration = configuration
        self.repository = repository
        self.catalog_reader = catalog_reader
        self.catalog_validator = catalog_validator
        self.event_recorder = event_recorder

    def reconcile_product_event(self, event: dict, now) -> dict:
        merchant = self.configuration.merchant
        event_type = event["type"]
        if event_type not in PRODUCT_EVENT_TYPES:
            raise ValueError("Unsupported product event type")
        product_ids = set(event["product_ids"])
        records = self.repository.list_pin_records_for_products(merchant.tenant_id, product_ids)
        summary = {
            "event_type": event_type,
            "affected_pins": len(records),
            "stale": [],
            "unchanged": [],
            "queued_live_actions": [],
            "feed_refreshed": False,
        }
        if not records:
            return summary
        eligible = None
        try:
            snapshot = self.catalog_reader.read_catalog_snapshot(merchant)
            findings = self.catalog_validator.inspect_catalog(merchant, snapshot, now)
            eligible = {
                product.product_id: product
                for product in self.catalog_validator.select_eligible_products(snapshot, findings)
            }
            summary["feed_refreshed"] = True
        except (ValueError, OSError):
            eligible = None
        for record in records:
            draft = record["draft"]
            product = eligible.get(draft.product_id) if eligible is not None else None
            unchanged = (
                product is not None
                and calculate_record_digest(product) == draft.product_digest
                and event_type not in UNAVAILABLE_EVENT_TYPES
            )
            if unchanged:
                summary["unchanged"].append(record["pin_id"])
                continue
            if record["state"] in STALEABLE_STATES:
                if self.repository.mark_pin_stale(
                    merchant.tenant_id,
                    record["pin_id"],
                    f"Product changed ({event_type}); prepare and approve a current draft.",
                ):
                    summary["stale"].append(record["pin_id"])
                    self._record("pin_stale", record, now, {"event_type": event_type})
                continue
            if record["state"] != "published" or not record["provider_pin_id"]:
                continue
            unavailable = event_type in UNAVAILABLE_EVENT_TYPES or (
                eligible is not None and product is None
            )
            if unavailable:
                action_id = self.repository.queue_live_pin_action(
                    merchant.tenant_id,
                    record["pin_id"],
                    record["provider_pin_id"],
                    "withdraw",
                    f"Product is no longer available ({event_type}).",
                    {},
                    now,
                )
            elif product is not None:
                payload = self.build_updated_pin_copy(merchant, product, draft)
                if not payload:
                    continue
                action_id = self.repository.queue_live_pin_action(
                    merchant.tenant_id,
                    record["pin_id"],
                    record["provider_pin_id"],
                    "update",
                    f"Product details changed ({event_type}); review the updated copy.",
                    payload,
                    now,
                )
            else:
                continue
            summary["queued_live_actions"].append(action_id)
        return summary

    @staticmethod
    def build_updated_pin_copy(merchant, product, draft) -> dict:
        """Template copy from current verified facts; only changed fields are proposed."""
        keys = [key for key in draft.selected_fact_keys if key in product.verified_facts]
        facts = " ".join(product.verified_facts[key] for key in keys)
        proposal = {
            "title": product.title,
            "description": PinCopyTemplateCatalog.render_description(
                draft.copy_locale,
                draft.creative_format,
                product.title,
                facts,
                draft.selected_keyword,
                merchant.brand_name,
            ),
            "alt_text": PinCopyTemplateCatalog.render_alt_text(
                draft.copy_locale, product.title, draft.creative_variant
            ),
        }
        if canonical_destination(draft.destination_url) != canonical_destination(
            product.product_url
        ):
            parsed = urlsplit(product.product_url)
            parameters = [
                (key, value)
                for key, value in parse_qsl(parsed.query, keep_blank_values=True)
                if not key.lower().startswith("utm_")
            ] + [
                (key, value)
                for key, value in parse_qsl(urlsplit(draft.destination_url).query)
                if key.lower().startswith("utm_")
            ]
            proposal["link"] = urlunsplit(parsed._replace(query=urlencode(parameters)))
        current = {
            "title": draft.title,
            "description": draft.description,
            "alt_text": draft.alt_text,
            "link": draft.destination_url,
        }
        return {key: value for key, value in proposal.items() if current.get(key) != value}

    def _record(self, event_type, record, now, payload):
        if self.event_recorder is not None:
            self.event_recorder.record_event(
                self.configuration.merchant.tenant_id,
                event_type,
                now,
                pin_id=record["pin_id"],
                product_id=record["draft"].product_id,
                payload=payload,
            )
