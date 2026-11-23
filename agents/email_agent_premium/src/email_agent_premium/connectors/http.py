"""Bounded HTTP reads. Exceptions intentionally omit credentials and response bodies."""

from __future__ import annotations

import os
import time
from collections.abc import Callable
from typing import Any
from urllib.parse import urlsplit

import httpx


class SourceError(RuntimeError):
    """A source could not supply a complete, trustworthy snapshot."""


class SourceOptions:
    """Validate shared configuration without storing credentials in the config."""

    @staticmethod
    def secret(env_name: str) -> str:
        value = os.environ.get(env_name)
        if not value:
            raise SourceError(f"Required credential environment variable is unset: {env_name}")
        return value

    @staticmethod
    def https_url(value: str) -> str:
        parsed = urlsplit(value)
        if (
            parsed.scheme != "https"
            or not parsed.hostname
            or parsed.username
            or parsed.password
            or parsed.query
            or parsed.fragment
        ):
            raise SourceError(
                "Source base URL must be HTTPS without credentials, query or fragment"
            )
        return value.rstrip("/")

    @staticmethod
    def page_limit(options: dict[str, Any]) -> int:
        limit = int(options.get("max_pages", 100))
        if not 1 <= limit <= 1000:
            raise SourceError("max_pages must be between 1 and 1000")
        return limit


class ReadOnlyHttpClient:
    """Only GET and GraphQL POST are exposed; no platform mutation operations."""

    def __init__(
        self, client: httpx.Client | None = None, sleeper: Callable[[float], None] = time.sleep
    ) -> None:
        self.client = client or httpx.Client(timeout=30, follow_redirects=False)
        self._owns_client = client is None
        self.sleeper = sleeper

    def close(self) -> None:
        if self._owns_client:
            self.client.close()

    def request(self, method: str, url: str, **kwargs: Any) -> httpx.Response:
        if method not in {"GET", "POST"}:
            raise SourceError("Unsupported read method")
        for attempt in range(3):
            try:
                response = self.client.request(
                    method,
                    url,
                    timeout=30,
                    follow_redirects=False,
                    **kwargs,
                )
            except (httpx.TimeoutException, httpx.TransportError):
                if attempt == 2:
                    raise SourceError(
                        "Source transport failed after three bounded attempts"
                    ) from None
                self.sleeper(0.25 * 2**attempt)
                continue
            if (response.status_code == 429 or response.status_code >= 500) and attempt < 2:
                self.sleeper(0.25 * 2**attempt)
                continue
            if response.status_code != 200:
                raise SourceError(f"Source returned HTTP {response.status_code}; snapshot rejected")
            return response
        raise SourceError("Source request failed")

    @staticmethod
    def json(response: httpx.Response) -> Any:
        try:
            return response.json()
        except ValueError:
            raise SourceError("Source returned invalid JSON") from None

    def get_bytes(self, url: str, max_bytes: int, **kwargs: Any) -> bytes:
        """Stream a GET under an enforced decompressed byte cap and retry budget."""
        for attempt in range(3):
            try:
                with self.client.stream(
                    "GET",
                    url,
                    timeout=30,
                    follow_redirects=False,
                    **kwargs,
                ) as response:
                    status = response.status_code
                    if (status == 429 or status >= 500) and attempt < 2:
                        self.sleeper(0.25 * 2**attempt)
                        continue
                    if status != 200:
                        raise SourceError(f"Source returned HTTP {status}; snapshot rejected")
                    payload = bytearray()
                    for chunk in response.iter_bytes(chunk_size=64 * 1024):
                        if len(payload) + len(chunk) > max_bytes:
                            raise SourceError("Snapshot feed exceeds configured byte limit")
                        payload.extend(chunk)
                    return bytes(payload)
            except (httpx.TimeoutException, httpx.TransportError):
                if attempt == 2:
                    raise SourceError(
                        "Source transport failed after three bounded attempts"
                    ) from None
                self.sleeper(0.25 * 2**attempt)
        raise SourceError("Source feed request failed")
