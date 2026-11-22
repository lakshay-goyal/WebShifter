"""Read normalized merchant-owned exports without guessing native-store API coverage."""

from pathlib import Path

from ..domain_models.marketing_evidence_models import MerchantMarketingSnapshot


class JsonMerchantSnapshotSource:
    def __init__(self, path: Path):
        self._path = path

    def collect_merchant_snapshot(self, tenant_id: str) -> MerchantMarketingSnapshot:
        if self._path.stat().st_size > 10_000_000:
            raise ValueError("Snapshot exceeds the 10 MB import limit")
        snapshot = MerchantMarketingSnapshot.model_validate_json(self._path.read_text())
        if snapshot.tenant_id != tenant_id:
            raise ValueError("Snapshot belongs to another tenant")
        return snapshot
