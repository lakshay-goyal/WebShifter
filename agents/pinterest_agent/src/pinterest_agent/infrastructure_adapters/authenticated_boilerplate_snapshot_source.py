"""Read current merchant products and explicitly dated evidence from a configured plugin feed."""

import os
import re
from urllib.parse import urlsplit

import httpx


class AuthenticatedBoilerplateSnapshotReader:
    def __init__(self, options, http_client=None):
        self.options = options
        self.client = http_client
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

    def read_snapshot(self, tenant_id):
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
            if response.status_code != 200 or len(response.content) > 5000000:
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
    def __init__(self, options, http_client=None):
        self.reader = AuthenticatedBoilerplateSnapshotReader(options, http_client)

    def read_catalog_snapshot(self, merchant):
        from ..domain_models.merchant_catalog_models import CatalogSnapshot

        snapshot = CatalogSnapshot.model_validate(
            self.reader.read_snapshot(merchant.tenant_id).get("launch_catalog", {})
        )
        if snapshot.tenant_id != merchant.tenant_id:
            raise ValueError("Catalog tenant mismatch")
        return snapshot


class AuthenticatedBoilerplateKeywordReader:
    def __init__(self, options, tenant_id):
        self.reader = AuthenticatedBoilerplateSnapshotReader(options)
        self.tenant_id = tenant_id

    def read_keyword_opportunities(self):
        from ..domain_models.merchant_catalog_models import KeywordOpportunity

        return [
            KeywordOpportunity.model_validate(value)
            for value in self.reader.read_snapshot(self.tenant_id).get("launch_research", [])
        ]
