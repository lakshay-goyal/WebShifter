"""Explicit single-attempt Pinterest v5 transport. Ambiguous acceptance is never retried."""

import os

import httpx

from ..domain_models.pin_publication_models import (
    PublicationReceipt,
    RateLimitedPublicationError,
    UncertainPublicationError,
)


class PinterestApiV5PinPublisher:
    def __init__(self, token_environment: str, http_client=None):
        self._token_environment = token_environment
        self._http_client = http_client or httpx.Client(timeout=30, follow_redirects=False)

    def publish_selected_pin(self, approval) -> PublicationReceipt:
        if approval.mode != "live":
            raise ValueError("Pinterest publisher requires an explicitly live approval")
        token = os.environ.get(self._token_environment)
        if not token:
            raise ValueError("Pinterest token environment variable is missing")
        try:
            account_response = self._http_client.get(
                "https://api.pinterest.com/v5/user_account",
                headers={"Authorization": f"Bearer {token}"},
            )
            account_response.raise_for_status()
            account_id = str(account_response.json()["id"])
        except (httpx.HTTPError, ValueError, KeyError, TypeError):
            raise ValueError("Unable to verify Pinterest token account before submission") from None
        if account_id != approval.account_id:
            raise ValueError("Pinterest token belongs to a different approved account")
        draft = approval.draft
        payload = {
            "board_id": draft.board_id,
            "title": draft.title,
            "description": draft.description,
            "alt_text": draft.alt_text,
            "link": draft.destination_url,
            "media_source": {"source_type": "image_url", "url": draft.image_url},
        }
        try:
            response = self._http_client.post(
                "https://api.pinterest.com/v5/pins",
                headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
                json=payload,
            )
        except httpx.HTTPError:
            raise UncertainPublicationError("Transport failed after possible submission") from None
        if response.status_code == 429:
            raise RateLimitedPublicationError(
                "Pinterest rejected with rate limit; operator must requeue deliberately"
            )
        if response.status_code in (200, 201):
            try:
                pin_id = str(response.json()["id"])
                if not pin_id.isdigit():
                    raise ValueError
            except (ValueError, KeyError, TypeError):
                raise UncertainPublicationError("Accepted response lacks a valid receipt") from None
            return PublicationReceipt(status="published", provider_pin_id=pin_id)
        if response.status_code >= 500 or response.status_code in (408, 409):
            raise UncertainPublicationError("Provider returned ambiguous submission result")
        raise ValueError(
            f"Pinterest rejected publication with HTTP {response.status_code}; response body withheld"
        )


class DryRunPinPublisher:
    def publish_selected_pin(self, approval) -> PublicationReceipt:
        if approval.mode != "dry_run":
            raise ValueError("Live approval cannot be submitted to dry-run adapter")
        return PublicationReceipt(status="dry_run")
