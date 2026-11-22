"""Import the normalized snapshot contract; no invented plugin endpoint."""

from __future__ import annotations

from datetime import datetime
from pathlib import Path

from pydantic import ValidationError

from ..domain import Snapshot
from .http import SourceError


class SnapshotNormalizer:
    """Shared trust boundary for local and authenticated remote snapshot feeds."""

    def normalize(
        self, payload: bytes, tenant_id: str, since: datetime, until: datetime, source_name: str
    ) -> Snapshot:
        if since.tzinfo is None or until.tzinfo is None or until <= since:
            raise SourceError("Collection window must contain ordered, timezone-aware timestamps")
        try:
            snapshot = Snapshot.model_validate_json(payload)
        except ValidationError:
            raise SourceError("Snapshot export does not satisfy the normalized contract") from None
        if snapshot.tenant_id != tenant_id:
            raise SourceError("Snapshot export tenant does not match the requested tenant")
        if snapshot.collected_at > datetime.now(snapshot.collected_at.tzinfo):
            raise SourceError("Snapshot collection timestamp cannot be in the future")
        return snapshot.model_copy(
            update={
                "source": source_name,
                "orders": [o for o in snapshot.orders if since <= o.occurred_at < until],
                "messages": [m for m in snapshot.messages if since <= m.sent_at < until],
                "events": [e for e in snapshot.events if since <= e.occurred_at < until],
            }
        )


class JsonSnapshotSource:
    """Read an operator-created export, preserving its actual collection time."""

    MAX_BYTES = 20 * 1024 * 1024

    def __init__(self, path: str | Path, source_name: str = "export") -> None:
        self.path = Path(path)
        self.source_name = source_name
        self.normalizer = SnapshotNormalizer()

    def collect(self, tenant_id: str, since: datetime, until: datetime) -> Snapshot:
        if self.path.stat().st_size > self.MAX_BYTES:
            raise SourceError("Snapshot export exceeds 20 MiB")
        with self.path.open("rb") as handle:
            payload = handle.read(self.MAX_BYTES + 1)
        if len(payload) > self.MAX_BYTES:
            raise SourceError("Snapshot export exceeds 20 MiB")
        return self.normalizer.normalize(payload, tenant_id, since, until, self.source_name)


class FixtureSnapshotSource(JsonSnapshotSource):
    """Explicitly named offline source with the same validation as real exports."""

    def __init__(self, path: str | Path) -> None:
        super().__init__(path, source_name="fixture")
