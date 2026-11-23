"""Json file data source."""

from __future__ import annotations

import json
from pathlib import Path

from whatsapp_agent_premium.data_models.application_exceptions import (
    DataCollectionError,
)
from whatsapp_agent_premium.data_models.collected_client_data import CollectedClientData
from whatsapp_agent_premium.data_models.time_windows import TimeWindow
from whatsapp_agent_premium.data_sources.collected_data_validation import (
    CollectedClientDataValidator,
)


class JsonFileClientDataSource:
    """Read canonical client data from a local JSON export without inventing freshness."""

    def __init__(self, path: str | Path, max_bytes: int = 10_000_000):
        self.path = Path(path)
        self.max_bytes = max_bytes

    def collect_client_data(self, tenant_id: str, window: TimeWindow) -> CollectedClientData:
        """Return tenant-scoped client records for the requested period; do not send messages."""
        try:
            if self.path.stat().st_size > self.max_bytes:
                raise DataCollectionError("Snapshot file exceeds configured byte limit")
            payload = json.loads(self.path.read_text())
        except (OSError, ValueError):
            raise DataCollectionError("Snapshot file unavailable or invalid JSON") from None
            # Fixture timestamps are retained, never refreshed to fake live data.
        return CollectedClientDataValidator().validate_collected_client_data(
            payload, tenant_id, require_collected_at=True
        )
