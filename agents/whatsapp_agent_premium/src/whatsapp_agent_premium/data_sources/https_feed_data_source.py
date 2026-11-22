"""Https feed data source."""

from __future__ import annotations

import httpx

from whatsapp_agent_premium.data_models.application_exceptions import (
    ConfigurationError,
    DataCollectionError,
)
from whatsapp_agent_premium.data_models.collected_client_data import CollectedClientData
from whatsapp_agent_premium.data_models.time_windows import TimeWindow
from whatsapp_agent_premium.data_sources.authenticated_http_reads import (
    AuthenticatedReadOnlyHttpClient,
    validate_public_https_source_url,
)
from whatsapp_agent_premium.data_sources.collected_data_merging import CollectedClientDataMerger
from whatsapp_agent_premium.data_sources.collected_data_validation import (
    CollectedClientDataValidator,
)


class AuthenticatedHttpsClientDataSource:
    """Read a bounded, authenticated and paginated canonical client-data feed."""

    def __init__(
        self, url: str, token: str, max_pages: int = 100, client: httpx.Client | None = None
    ):
        self.url = validate_public_https_source_url(url)
        if not token or not 1 <= max_pages <= 1000:
            raise ConfigurationError("HTTPS source needs credentials and max_pages in 1..1000")
        self.token = token
        self.max_pages = max_pages
        self.http = AuthenticatedReadOnlyHttpClient(client)

    def collect_client_data(self, tenant_id: str, window: TimeWindow) -> CollectedClientData:
        """Return tenant-scoped client records for the requested period; do not send messages."""
        snapshots = []
        cursor = None
        seen = set()
        for _ in range(self.max_pages):
            params = {
                "tenant_id": tenant_id,
                "start": window.start.isoformat(),
                "end": window.end.isoformat(),
            }
            if cursor is not None:
                params["cursor"] = cursor
            data = self.http.request_read_only_json_response(
                "GET", self.url, params=params, headers={"Authorization": f"Bearer {self.token}"}
            )
            if not isinstance(data, dict) or set(data) != {"snapshot", "next_cursor"}:
                raise DataCollectionError("HTTPS feed requires snapshot and next_cursor fields")
            snapshots.append(
                CollectedClientDataValidator().validate_collected_client_data(
                    data["snapshot"], tenant_id, require_collected_at=True
                )
            )
            cursor = data["next_cursor"]
            if cursor is None:
                return CollectedClientDataMerger().merge_collected_client_data(snapshots, tenant_id)
            if not isinstance(cursor, str) or not cursor or len(cursor) > 2048 or cursor in seen:
                raise DataCollectionError("HTTPS feed returned invalid or repeated cursor")
            seen.add(cursor)
        raise DataCollectionError("HTTPS source page limit reached; snapshot incomplete")
