"""Read-only source adapters behind the SnapshotSource port."""

from .composite import CompositeSnapshotSource
from .domain_audit import SenderDomainAudit, SenderDomainAuditor
from .http_snapshot import HTTPSnapshotSource
from .json_source import FixtureSnapshotSource, JsonSnapshotSource
from .shopify import ShopifySnapshotSource
from .woocommerce import WooCommerceSnapshotSource

__all__ = [
    "CompositeSnapshotSource",
    "FixtureSnapshotSource",
    "HTTPSnapshotSource",
    "JsonSnapshotSource",
    "SenderDomainAudit",
    "SenderDomainAuditor",
    "ShopifySnapshotSource",
    "WooCommerceSnapshotSource",
]
