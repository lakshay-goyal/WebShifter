"""One bounded POST per approved Pin; ambiguous outcomes are never retried here."""

import os

import httpx

from pinterest_agent.domain_models.pinterest_launch_models import PublicationOutcome


class DryRunPinterestPinPublisher:
    def publish_selected_pin(self, draft, merchant) -> PublicationOutcome:
        return PublicationOutcome(
            status="dry_run", message="Validated preview only. No Pinterest API request was made."
        )


class PinterestApiV5PinPublisher:
    def __init__(self, token_environment: str, http_client=None):
        self.token_environment = token_environment
        self.http_client = http_client or httpx.Client(timeout=30, follow_redirects=False)

    def publish_selected_pin(self, draft, merchant) -> PublicationOutcome:
        token = os.environ.get(self.token_environment)
        if not token:
            return PublicationOutcome(status="rejected", message="Pinterest token is unavailable")
        headers = {"Authorization": f"Bearer {token}"}
        # All URL paths are fixed except the validated numeric board ID.
        if not draft.board_id or not draft.board_id.isdigit():
            return PublicationOutcome(
                status="rejected", message="Verified numeric board ID required"
            )
        try:
            account = self.http_client.get(
                "https://api.pinterest.com/v5/user_account", headers=headers
            )
            board = self.http_client.get(
                f"https://api.pinterest.com/v5/boards/{draft.board_id}", headers=headers
            )
            if account.status_code != 200 or board.status_code != 200:
                return PublicationOutcome(
                    status="rejected", message="Account/board preflight failed"
                )
            account_name = account.json().get("username")
            owner = (board.json().get("owner") or {}).get("username")
            if account_name != merchant.pinterest_account_username or owner != account_name:
                return PublicationOutcome(
                    status="rejected",
                    message="Token account or board owner does not match merchant",
                )
        except (httpx.HTTPError, ValueError, TypeError):
            return PublicationOutcome(
                status="rejected", message="Account/board preflight unavailable"
            )
        try:
            response = self.http_client.post(
                "https://api.pinterest.com/v5/pins",
                headers=headers,
                json={
                    "board_id": draft.board_id,
                    "title": draft.title,
                    "description": draft.description,
                    "alt_text": draft.alt_text,
                    "link": draft.destination_url,
                    "media_source": {"source_type": "image_url", "url": draft.image_url},
                },
            )
        except httpx.HTTPError:
            return PublicationOutcome(
                status="uncertain",
                message="Submission outcome is unknown; inspect Pinterest manually.",
            )
        if response.status_code in (200, 201):
            try:
                provider_id = response.json()["id"]
                if not isinstance(provider_id, str) or not provider_id.isdigit():
                    raise ValueError("Invalid provider identity")
            except (ValueError, KeyError, TypeError):
                return PublicationOutcome(
                    status="uncertain", message="Accepted response lacks a valid Pin ID"
                )
            return PublicationOutcome(
                status="published",
                provider_pin_id=provider_id,
                message="Pinterest accepted the Pin.",
            )
        if response.status_code == 429:
            return PublicationOutcome(
                status="rate_limited", message="Pinterest rate limit; no automatic resubmission."
            )
        if response.status_code >= 500 or response.status_code in (408, 409):
            return PublicationOutcome(
                status="uncertain", message="Provider could not confirm submission outcome"
            )
        return PublicationOutcome(
            status="rejected",
            message=f"Pinterest rejected publication (HTTP {response.status_code}).",
        )
