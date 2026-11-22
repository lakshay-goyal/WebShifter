"""Campaign/link identifiers without recipient addresses in URL parameters."""

from __future__ import annotations

import hashlib
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from .domain import Snapshot, TenantConfig


class CampaignLinkService:
    def decorate(
        self, snapshot: Snapshot, config: TenantConfig, campaign_id: str, message_id: str
    ) -> tuple[Snapshot, TenantConfig]:
        products = [
            product.model_copy(
                update={"url": self.tag(product.url, campaign_id, message_id, product.id)}
            )
            for product in snapshot.products
        ]
        return snapshot.model_copy(update={"products": products}), config.model_copy(
            update={"store_url": self.tag(config.store_url, campaign_id, message_id, "store")}
        )

    def tag(self, url: str, campaign_id: str, message_id: str, target: str) -> str:
        parts = urlsplit(url)
        query = dict(parse_qsl(parts.query, keep_blank_values=True))
        link_id = hashlib.sha256(f"{message_id}:{target}".encode()).hexdigest()[:24]
        query.update(
            utm_source="email", utm_medium="email", utm_campaign=campaign_id, utm_content=link_id
        )
        return urlunsplit(
            (parts.scheme, parts.netloc, parts.path, urlencode(query), parts.fragment)
        )
