"""Combined client data sources."""

from __future__ import annotations

from whatsapp_agent_premium.data_models.collected_client_data import CollectedClientData
from whatsapp_agent_premium.data_models.service_interfaces import ClientDataSource
from whatsapp_agent_premium.data_models.time_windows import TimeWindow
from whatsapp_agent_premium.data_sources.collected_data_merging import CollectedClientDataMerger


class CombinedClientDataSource:
    """Collect several read-only sources and combine them without silently resolving conflicts."""

    def __init__(self, sources: list[ClientDataSource]):
        self.sources = list(sources)
        self.merger = CollectedClientDataMerger()

    def collect_client_data(self, tenant_id: str, window: TimeWindow) -> CollectedClientData:
        """Return tenant-scoped client records for the requested period; do not send messages."""
        return self.merger.merge_collected_client_data(
            [s.collect_client_data(tenant_id, window) for s in self.sources], tenant_id
        )
