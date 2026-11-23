"""Authenticated http reads."""

from __future__ import annotations

import ipaddress
from urllib.parse import urlsplit

import httpx

from whatsapp_agent_premium.data_models.application_exceptions import (
    ConfigurationError,
    DataCollectionError,
)


def validate_public_https_source_url(url: str) -> str:
    parsed = urlsplit(url)
    if (
        parsed.scheme != "https"
        or not parsed.hostname
        or parsed.username
        or parsed.password
        or parsed.fragment
        or parsed.hostname.lower() in {"localhost", "localhost.localdomain"}
        or parsed.hostname.lower().endswith((".localhost", ".local"))
    ):
        raise ConfigurationError("Source URL must be public HTTPS without credentials or fragments")
    try:
        address = ipaddress.ip_address(parsed.hostname)
    except ValueError:
        address = None
    if address is not None and not address.is_global:
        raise ConfigurationError("Source URL cannot target a non-public IP address")
    return url


class AuthenticatedReadOnlyHttpClient:
    """Bound requests and scrub provider errors so credentials never enter logs."""

    def __init__(self, client: httpx.Client | None = None, max_bytes: int = 10_000_000):
        self.client = client
        self.max_bytes = max_bytes

    def request_read_only_json_response(self, method: str, url: str, **kwargs):
        try:
            # Per-call clients avoid leaking connections in short-lived cron processes.
            if self.client is None:
                with httpx.Client(timeout=30, follow_redirects=False) as client:
                    return self._read_bounded_json_response(client, method, url, kwargs)
            return self._read_bounded_json_response(self.client, method, url, kwargs)
        except DataCollectionError:
            raise
        except (httpx.HTTPError, ValueError, TypeError):
            raise DataCollectionError("Source request failed or returned invalid JSON") from None

    def _read_bounded_json_response(self, client, method, url, kwargs):
        with client.stream(method, url, timeout=30, follow_redirects=False, **kwargs) as response:
            if response.status_code < 200 or response.status_code >= 300:
                raise DataCollectionError(f"Source request returned HTTP {response.status_code}")
            content = bytearray()
            for block in response.iter_bytes():
                content.extend(block)
                if len(content) > self.max_bytes:
                    raise DataCollectionError("Source response exceeds configured byte limit")
            import json

            return json.loads(content)
