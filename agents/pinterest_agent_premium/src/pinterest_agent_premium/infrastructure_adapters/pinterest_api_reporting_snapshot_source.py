"""Enrich a merchant export with authorized, nonoverlapping daily Pinterest evidence."""

from __future__ import annotations

import os
from collections.abc import Callable
from datetime import UTC, date, datetime, time, timedelta

import httpx
from pydantic import Field

from ..domain_models.marketing_evidence_models import (
    EvidenceModel,
    KeywordTrendEvidence,
    MerchantMarketingSnapshot,
    PinPerformanceEvidence,
)
from ..service_contracts.marketing_service_ports import MerchantSnapshotSource


class PinterestReportingSourceConfiguration(EvidenceModel):
    """Only account references and routing options; credentials remain in the environment."""

    account_id: str = Field(pattern=r"^[0-9]{1,30}$")
    token_environment: str = "PINTEREST_ACCESS_TOKEN"
    analytics_lookback_days: int = Field(default=62, ge=1, le=89)
    trends_region: str | None = Field(default=None, pattern=r"^[A-Z_]{2,30}$")
    keyword_categories: dict[str, str] = Field(default_factory=dict, max_length=50)


class PinterestApiReportingSnapshotSource:
    """Replace organic aggregates with exact account/day buckets, preserving store age.

    The base source owns merchant catalog and orders. This adapter makes read-only
    requests to Pinterest's fixed API host, checks token ownership, and imports
    account organic totals. It deliberately does not infer product-level results
    from those totals, fetch audience data or refresh the age of merchant exports.
    """

    _API_BASE = "https://api.pinterest.com/v5"

    def __init__(
        self,
        merchant_source: MerchantSnapshotSource,
        configuration: PinterestReportingSourceConfiguration,
        *,
        clock: Callable[[], datetime] | None = None,
        http_client: httpx.Client | None = None,
    ):
        self._merchant_source = merchant_source
        self._configuration = configuration
        self._clock = clock or (lambda: datetime.now(UTC))
        self._http_client = http_client

    def collect_merchant_snapshot(self, tenant_id: str) -> MerchantMarketingSnapshot:
        snapshot = self._merchant_source.collect_merchant_snapshot(tenant_id)
        if snapshot.tenant_id != tenant_id:
            raise ValueError("Reporting source received another tenant's merchant snapshot")
        token = os.environ.get(self._configuration.token_environment)
        if not token:
            raise ValueError("Pinterest reporting token environment variable is missing")
        now = self._clock()
        if now.utcoffset() is None:
            raise ValueError("Reporting clock must include a timezone")
        today = now.astimezone(UTC).date()
        first_day = today - timedelta(days=self._configuration.analytics_lookback_days)
        last_day = today - timedelta(days=1)
        headers = {"Authorization": f"Bearer {token}"}
        client = self._http_client or httpx.Client(timeout=20, follow_redirects=False)
        try:
            account = self._read_pinterest_json(client, "/user_account", headers)
            if account.get("id") != self._configuration.account_id:
                raise ValueError("Pinterest reporting token belongs to another account")
            payload = self._read_pinterest_json(
                client,
                "/user_account/analytics",
                headers,
                {
                    "start_date": first_day.isoformat(),
                    "end_date": last_day.isoformat(),
                    "content_type": "ORGANIC",
                    "source": "YOUR_PINS",
                    "split_field": "NO_SPLIT",
                    "metric_types": "IMPRESSION,SAVE,OUTBOUND_CLICK",
                },
            )
            rows = self._normalize_daily_analytics(payload, first_day, last_day)
            keywords = snapshot.keywords
            if self._configuration.trends_region:
                region = self._configuration.trends_region
                trends = self._read_pinterest_json(
                    client, f"/trends/keywords/{region}/top/growing", headers, {"limit": "50"}
                )
                keywords = self._normalize_authorized_trends(trends, snapshot, now)
            values = snapshot.model_dump()
            values.update(performance=rows, keywords=keywords)
            return MerchantMarketingSnapshot.model_validate(values)
        finally:
            if self._http_client is None:
                client.close()

    def _read_pinterest_json(self, client, path, headers, parameters=None) -> dict:
        try:
            response = client.get(
                self._API_BASE + path,
                headers=headers,
                params=parameters,
                follow_redirects=False,
            )
        except httpx.RequestError:
            raise ValueError("Pinterest reporting request failed; retry the read later") from None
        if response.status_code != 200:
            raise ValueError(f"Pinterest reporting returned HTTP {response.status_code}")
        if len(response.content) > 2_000_000:
            raise ValueError("Pinterest reporting response exceeds the import limit")
        try:
            payload = response.json()
        except ValueError:
            raise ValueError("Pinterest reporting response was not JSON") from None
        if not isinstance(payload, dict):
            raise ValueError("Pinterest reporting response must be an object")
        return payload

    def _normalize_daily_analytics(self, payload, first_day, last_day) -> tuple:
        if set(payload) not in ({"all"}, {"ALL"}):
            raise ValueError("Expected one unsplit account analytics group")
        group = next(iter(payload.values()))
        if not isinstance(group, dict) or not isinstance(group.get("daily_metrics"), list):
            raise ValueError("Pinterest reporting daily metrics are missing")
        by_day = {}
        for record in group["daily_metrics"]:
            if not isinstance(record, dict):
                raise ValueError("Invalid Pinterest daily metric record")
            day = date.fromisoformat(record["date"])
            if day < first_day or day > last_day or day in by_day:
                raise ValueError("Overlapping or out-of-window Pinterest daily metric bucket")
            by_day[day] = record
        rows = []
        day = first_day
        while day <= last_day:
            record = by_day.get(day, {})
            # Processing, estimated and omitted days stay unknown rather than zero.
            metrics = record.get("metrics", {}) if record.get("data_status") == "READY" else {}
            if not isinstance(metrics, dict):
                raise ValueError("Invalid Pinterest metric values")
            values = {}
            for target, source in (
                ("impressions", "IMPRESSION"),
                ("saves", "SAVE"),
                ("outbound_clicks", "OUTBOUND_CLICK"),
            ):
                value = metrics.get(source)
                if value is not None and (
                    isinstance(value, bool)
                    or not isinstance(value, (int, float))
                    or value < 0
                    or value != int(value)
                ):
                    raise ValueError("Pinterest count metrics must be nonnegative integers")
                values[target] = int(value) if value is not None else None
            rows.append(
                PinPerformanceEvidence(
                    record_id=f"pinterest-organic:{self._configuration.account_id}:{day}",
                    pin_id=f"account:{self._configuration.account_id}",
                    product_id="account_aggregate",
                    observed_at=datetime.combine(day, time(), tzinfo=UTC),
                    **values,
                )
            )
            day += timedelta(days=1)
        return tuple(rows)

    def _normalize_authorized_trends(self, payload, snapshot, now) -> tuple:
        records = payload.get("trends")
        if not isinstance(records, list) or len(records) > 50:
            raise ValueError("Invalid Pinterest trend response")
        categories = {product.category for product in snapshot.products}
        mapped = {}
        for record in records:
            if not isinstance(record, dict):
                raise ValueError("Invalid Pinterest trend record")
            keyword = record.get("keyword")
            category = self._configuration.keyword_categories.get(keyword)
            # Category relevance is explicitly supplied by the merchant, never guessed.
            if not category or category not in categories:
                continue
            mapped[keyword] = KeywordTrendEvidence(
                keyword=keyword,
                category=category,
                observed_at=now,
                source=(
                    f"pinterest_api:growing:{self._configuration.trends_region}:"
                    f"retrieved_at:{now.isoformat()}"
                ),
                relative_interest=None,
            )
        return tuple(mapped.values())
