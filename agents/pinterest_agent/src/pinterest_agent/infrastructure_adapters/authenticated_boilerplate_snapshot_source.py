"""Read current merchant products and explicitly dated evidence from a configured plugin feed."""

import os
import re
import time
from urllib.parse import urlsplit

import httpx

MAX_SNAPSHOT_BYTES = 15_000_000


class AuthenticatedBoilerplateSnapshotReader:
    """One authenticated feed read, reused by every consumer within a short window.

    A single prepare previously fetched the full snapshot three times (settings refresh,
    catalog, keywords). Sharing one reader instance with a bounded cache keeps it to one.
    """

    def __init__(self, options, http_client=None, cache_seconds: float = 120, clock=time.monotonic):
        self.options = options
        self.client = http_client
        self.cache_seconds = cache_seconds
        self.clock = clock
        self._cache: dict[str, tuple[float, dict]] = {}
        self.fetch_count = 0
        url = urlsplit(str(options.get("snapshot_url", "")))
        if (
            url.port not in (None, 443)
            or url.scheme != "https"
            or not url.hostname
            or url.username
            or url.password
            or url.fragment
        ):
            raise ValueError("Plugin snapshot_url must be credential-free HTTPS")
        import ipaddress

        try:
            if not ipaddress.ip_address(url.hostname).is_global:
                raise ValueError("Private feed host forbidden")
        except ValueError as error:
            if "Private" in str(error):
                raise
            if (
                url.hostname.endswith((".local", ".internal", ".localhost"))
                or "." not in url.hostname
            ):
                raise ValueError("Public feed host required") from None

    def invalidate(self):
        self._cache.clear()

    def read_snapshot(self, tenant_id):
        cached = self._cache.get(tenant_id)
        if cached and self.clock() - cached[0] < self.cache_seconds:
            return cached[1]
        value = self._fetch_snapshot(tenant_id)
        self._cache[tenant_id] = (self.clock(), value)
        return value

    def _fetch_snapshot(self, tenant_id):
        self.fetch_count += 1
        name = str(self.options.get("feed_token_environment", ""))
        if not re.fullmatch(r"[A-Z][A-Z0-9_]{1,100}", name):
            raise ValueError("Invalid feed secret environment reference")
        token = os.environ.get(name, "")
        if len(token) < 32:
            raise ValueError("Plugin feed token is missing or too short")
        client = self.client or httpx.Client(timeout=30, follow_redirects=False)
        try:
            response = client.get(
                self.options["snapshot_url"],
                headers={"Authorization": f"Bearer {token}"},
                follow_redirects=False,
            )
            if response.status_code != 200 or len(response.content) > MAX_SNAPSHOT_BYTES:
                raise ValueError("Plugin feed unavailable or exceeds import limit")
            value = response.json()
            if not isinstance(value, dict) or value.get("tenant_id") != tenant_id:
                raise ValueError("Plugin feed belongs to another tenant")
            return value
        except httpx.HTTPError:
            raise ValueError("Plugin feed request failed") from None
        finally:
            if self.client is None:
                client.close()


class AuthenticatedBoilerplateCatalogReader:
    def __init__(self, options, http_client=None, snapshot_reader=None):
        self.reader = snapshot_reader or AuthenticatedBoilerplateSnapshotReader(
            options, http_client
        )

    def read_catalog_snapshot(self, merchant):
        from ..domain_models.merchant_catalog_models import CatalogSnapshot

        snapshot = CatalogSnapshot.model_validate(
            self.reader.read_snapshot(merchant.tenant_id).get("launch_catalog", {})
        )
        if snapshot.tenant_id != merchant.tenant_id:
            raise ValueError("Catalog tenant mismatch")
        return snapshot


class AuthenticatedBoilerplateKeywordReader:
    def __init__(self, options, tenant_id, snapshot_reader=None):
        self.reader = snapshot_reader or AuthenticatedBoilerplateSnapshotReader(options)
        self.tenant_id = tenant_id

    def read_keyword_opportunities(self):
        from ..domain_models.merchant_catalog_models import KeywordOpportunity

        return [
            KeywordOpportunity.model_validate(value)
            for value in self.reader.read_snapshot(self.tenant_id).get("launch_research", [])
        ]
