"""Authenticated reads from an explicitly configured, existing snapshot feed."""

from __future__ import annotations

from datetime import datetime
from typing import Any

import httpx

from ..domain import Snapshot
from .http import ReadOnlyHttpClient, SourceError, SourceOptions
from .json_source import SnapshotNormalizer


class HTTPSnapshotSource:
    """Options: url, token_env, max_bytes (default and ceiling: 20 MiB).

    This does not assume that any current plugin already exposes the feed. The
    operator supplies an existing authenticated endpoint returning `Snapshot` JSON.
    """

    def __init__(self, options: dict[str, Any], client: httpx.Client | None = None) -> None:
        url = str(options.get("url", ""))
        SourceOptions.https_url(url)
        # Preserve a meaningful trailing slash; following a redirect is forbidden.
        self.url = url
        self.token_env = str(options.get("token_env", "EMAIL_PREMIUM_SOURCE_TOKEN"))
        self.max_bytes = int(options.get("max_bytes", 20 * 1024 * 1024))
        if not 1 <= self.max_bytes <= 20 * 1024 * 1024:
            raise SourceError("max_bytes must be between 1 and 20971520")
        self.http = ReadOnlyHttpClient(client)
        self.normalizer = SnapshotNormalizer()

    def collect(self, tenant_id: str, since: datetime, until: datetime) -> Snapshot:
        if since.tzinfo is None or until.tzinfo is None or until <= since:
            raise SourceError("Collection window must contain ordered, timezone-aware timestamps")
        payload = self.http.get_bytes(
            self.url,
            max_bytes=self.max_bytes,
            headers={
                "Authorization": f"Bearer {SourceOptions.secret(self.token_env)}",
                "Accept": "application/json",
            },
        )
        return self.normalizer.normalize(payload, tenant_id, since, until, "http_snapshot")

    def close(self) -> None:
        self.http.close()
