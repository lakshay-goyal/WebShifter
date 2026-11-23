"""A provider submission is acceptance, never proof of inbox delivery."""

from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path

import httpx

from ..domain import Envelope
from .rendering import BrandedEmailRenderer


class DeliveryRejected(RuntimeError):
    """Provider explicitly rejected this request; optional bounded retry is possible."""

    def __init__(self, message: str, *, retryable: bool = False, status_code: int | None = None):
        super().__init__(message)
        self.retryable = retryable
        self.status_code = status_code


class DeliveryUncertain(RuntimeError):
    """Submission may have reached the provider. Hold for operator reconciliation."""


class ResendDeliveryProvider:
    is_dry_run = False

    def __init__(self, api_key: str, client: httpx.Client | None = None):
        if not api_key or re.search(r"[\r\n]", api_key):
            raise ValueError("A valid provider API key is required")
        self._api_key = api_key
        self.client = (
            client
            if client is not None
            else httpx.Client(
                timeout=httpx.Timeout(30, connect=10),
                follow_redirects=False,
            )
        )

    def send(self, envelope: Envelope, idempotency_key: str) -> str:
        BrandedEmailRenderer._mailbox(envelope.recipient)
        BrandedEmailRenderer._mailbox(envelope.sender)
        if envelope.reply_to:
            BrandedEmailRenderer._mailbox(envelope.reply_to)
        if (
            not idempotency_key
            or len(idempotency_key) > 256
            or re.search(r"[\r\n]", idempotency_key)
        ):
            raise ValueError("Invalid provider idempotency key")
        if re.search(r"[\r\n]", envelope.subject):
            raise ValueError("Invalid subject")
        if any(re.search(r"[\r\n]", key + value) for key, value in envelope.headers.items()):
            raise ValueError("Invalid email header")
        body = {
            "from": envelope.sender,
            "to": [envelope.recipient],
            "subject": envelope.subject,
            "html": envelope.html,
            "text": envelope.text,
            "headers": envelope.headers,
        }
        if envelope.reply_to:
            body["reply_to"] = envelope.reply_to
        try:
            # Never automatically retry POST, even with provider's 24h idempotency window.
            response = self.client.post(
                "https://api.resend.com/emails",
                json=body,
                headers={
                    "Authorization": f"Bearer {self._api_key}",
                    "Idempotency-Key": idempotency_key,
                },
            )
        except (httpx.ConnectError, httpx.ConnectTimeout) as exc:
            raise DeliveryRejected(
                "Provider connection could not be established", retryable=True
            ) from exc
        except httpx.HTTPError as exc:
            raise DeliveryUncertain(
                "Provider submission result is unknown; reconcile before retry"
            ) from exc
        if 400 <= response.status_code < 500:
            raise DeliveryRejected(
                f"Provider rejected submission (HTTP {response.status_code})",
                retryable=response.status_code == 429,
                status_code=response.status_code,
            )
        if not 200 <= response.status_code < 300:
            raise DeliveryUncertain(f"Provider returned ambiguous HTTP {response.status_code}")
        try:
            provider_id = response.json()["id"]
            if not isinstance(provider_id, str) or not provider_id or len(provider_id) > 256:
                raise ValueError("Invalid provider id")
            return provider_id
        except (ValueError, KeyError, TypeError) as exc:
            raise DeliveryUncertain("Provider accepted request without a usable receipt") from exc


class DryRunDeliveryProvider:
    is_dry_run = True

    def __init__(self, output_dir: str | Path | None = None):
        self.output_dir = Path(output_dir) if output_dir is not None else None
        self.envelopes: dict[str, Envelope] = {}

    def send(self, envelope: Envelope, idempotency_key: str) -> str:
        digest = hashlib.sha256(f"{envelope.tenant_id}:{idempotency_key}".encode()).hexdigest()
        previous = self.envelopes.get(digest)
        if previous is not None and previous != envelope:
            raise DeliveryRejected("Dry-run idempotency key was reused with different content")
        self.envelopes[digest] = envelope
        if self.output_dir is not None:
            self.output_dir.mkdir(parents=True, exist_ok=True)
            json_path = self.output_dir / f"{digest}.json"
            encoded = envelope.model_dump(mode="json")
            if json_path.exists() and json.loads(json_path.read_text()) != encoded:
                raise DeliveryRejected("Dry-run idempotency key was reused with different content")
            json_path.write_text(json.dumps(encoded, ensure_ascii=False, indent=2))
            (self.output_dir / f"{digest}.html").write_text(envelope.html)
            (self.output_dir / f"{digest}.txt").write_text(envelope.text)
        return f"dry-run:{digest}"
