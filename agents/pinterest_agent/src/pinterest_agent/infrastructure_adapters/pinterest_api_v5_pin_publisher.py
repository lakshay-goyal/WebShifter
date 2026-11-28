"""One bounded POST per approved Pin; ambiguous outcomes are never retried here.

A 429 is a definite "not processed" answer, so it is reported as ``rate_limited`` with the
provider's Retry-After; the publication service schedules the bounded retry. A 401 refreshes
the OAuth access token once and repeats the same request (401 also means not processed).
"""

import base64
from datetime import UTC, datetime

import httpx

from pinterest_agent.domain_models.pinterest_launch_models import (
    LivePinActionOutcome,
    PublicationOutcome,
)
from pinterest_agent.feature_services.rate_limit_retry_policy import parse_retry_after_seconds
from pinterest_agent.infrastructure_adapters.pinterest_oauth_token_provider import (
    StaticEnvironmentTokenProvider,
)

PINTEREST_API = "https://api.pinterest.com/v5"


class PinterestTokenUnavailable(ValueError):
    pass


class PinterestApiV5Session:
    """Authorized fixed-host requests with one refresh-and-repeat on 401."""

    def __init__(self, token_provider, http_client=None, clock=lambda: datetime.now(UTC)):
        if isinstance(token_provider, str):
            token_provider = StaticEnvironmentTokenProvider(token_provider)
        self.token_provider = token_provider
        self.http_client = http_client or httpx.Client(timeout=30, follow_redirects=False)
        self.clock = clock

    def request(self, method: str, path: str, **options) -> httpx.Response:
        if not path.startswith("/"):
            raise ValueError("Pinterest API paths are fixed")
        try:
            token = self.token_provider.read_access_token()
        except ValueError as error:
            raise PinterestTokenUnavailable(str(error)) from None
        if not token:
            raise PinterestTokenUnavailable("Pinterest token is unavailable")
        response = self._send(method, path, token, options)
        if response.status_code == 401:
            try:
                refreshed = self.token_provider.read_access_token(force_refresh=True)
            except ValueError:
                refreshed = None
            if refreshed and refreshed != token:
                response = self._send(method, path, refreshed, options)
        return response

    def _send(self, method, path, token, options):
        return self.http_client.request(
            method,
            PINTEREST_API + path,
            headers={"Authorization": f"Bearer {token}"},
            **options,
        )

    def retry_after(self, response: httpx.Response) -> int | None:
        return parse_retry_after_seconds(response.headers.get("retry-after"), self.clock())


class DryRunPinterestPinPublisher:
    def publish_selected_pin(self, draft, merchant, creative_bytes=None) -> PublicationOutcome:
        return PublicationOutcome(
            status="dry_run", message="Validated preview only. No Pinterest API request was made."
        )

    def update_published_pin(self, provider_pin_id, payload, merchant) -> LivePinActionOutcome:
        return LivePinActionOutcome(status="dry_run", message="Dry run: no Pin was updated.")

    def withdraw_published_pin(self, provider_pin_id, merchant) -> LivePinActionOutcome:
        return LivePinActionOutcome(status="dry_run", message="Dry run: no Pin was withdrawn.")


class PinterestApiV5PinPublisher:
    def __init__(self, token_provider, http_client=None, clock=lambda: datetime.now(UTC)):
        self.session = PinterestApiV5Session(token_provider, http_client, clock)

    def _preflight(self, draft, merchant) -> PublicationOutcome | None:
        if not draft.board_id or not draft.board_id.isdigit():
            return PublicationOutcome(
                status="rejected", message="Verified numeric board ID required"
            )
        try:
            account = self.session.request("GET", "/user_account")
            # All URL paths are fixed except the validated numeric board ID.
            board = self.session.request("GET", f"/boards/{draft.board_id}")
            for response in (account, board):
                if response.status_code == 429:
                    return PublicationOutcome(
                        status="rate_limited",
                        message="Pinterest rate limit during preflight; nothing was submitted.",
                        retry_after_seconds=self.session.retry_after(response),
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
        except PinterestTokenUnavailable as error:
            return PublicationOutcome(status="rejected", message=str(error))
        except (httpx.HTTPError, ValueError, TypeError):
            return PublicationOutcome(
                status="rejected", message="Account/board preflight unavailable"
            )
        return None

    def publish_selected_pin(self, draft, merchant, creative_bytes=None) -> PublicationOutcome:
        blocked = self._preflight(draft, merchant)
        if blocked is not None:
            return blocked
        media = (
            {
                "source_type": "image_base64",
                "content_type": "image/jpeg",
                "data": base64.b64encode(creative_bytes).decode(),
            }
            if creative_bytes
            else {"source_type": "image_url", "url": draft.image_url}
        )
        try:
            response = self.session.request(
                "POST",
                "/pins",
                json={
                    "board_id": draft.board_id,
                    "title": draft.title,
                    "description": draft.description,
                    "alt_text": draft.alt_text,
                    "link": draft.destination_url,
                    "media_source": media,
                },
            )
        except PinterestTokenUnavailable as error:
            return PublicationOutcome(status="rejected", message=str(error))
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
                status="rate_limited",
                message="Pinterest rate limit; the Pin was not created and will be retried.",
                retry_after_seconds=self.session.retry_after(response),
            )
        if response.status_code >= 500 or response.status_code in (408, 409):
            return PublicationOutcome(
                status="uncertain", message="Provider could not confirm submission outcome"
            )
        return PublicationOutcome(
            status="rejected",
            message=f"Pinterest rejected publication (HTTP {response.status_code}).",
        )

    def _live_action(self, method, provider_pin_id, **options) -> LivePinActionOutcome:
        if not str(provider_pin_id).isdigit():
            return LivePinActionOutcome(status="rejected", message="Invalid provider Pin ID")
        try:
            response = self.session.request(method, f"/pins/{provider_pin_id}", **options)
        except PinterestTokenUnavailable as error:
            return LivePinActionOutcome(status="rejected", message=str(error))
        except httpx.HTTPError:
            return LivePinActionOutcome(
                status="uncertain", message="Outcome unknown; inspect the Pin before retrying."
            )
        if response.status_code in (200, 201, 204):
            return LivePinActionOutcome(status="applied", message="Pinterest applied the change.")
        if response.status_code == 404 and method == "DELETE":
            return LivePinActionOutcome(status="applied", message="Pin no longer exists.")
        if response.status_code == 429:
            return LivePinActionOutcome(
                status="rate_limited",
                message="Pinterest rate limit; retry later.",
                retry_after_seconds=self.session.retry_after(response),
            )
        if response.status_code >= 500:
            return LivePinActionOutcome(
                status="uncertain", message="Provider could not confirm the change."
            )
        return LivePinActionOutcome(
            status="rejected",
            message=f"Pinterest rejected the change (HTTP {response.status_code}).",
        )

    def update_published_pin(self, provider_pin_id, payload, merchant) -> LivePinActionOutcome:
        allowed = {
            key: payload[key]
            for key in ("title", "description", "alt_text", "link")
            if key in payload
        }
        return self._live_action("PATCH", provider_pin_id, json=allowed)

    def withdraw_published_pin(self, provider_pin_id, merchant) -> LivePinActionOutcome:
        return self._live_action("DELETE", provider_pin_id)


class PinterestApiV5PinAnalyticsReader:
    """Daily organic metrics for one published Pin (GET /v5/pins/{id}/analytics)."""

    METRICS = ("IMPRESSION", "SAVE", "OUTBOUND_CLICK", "PIN_CLICK")

    def __init__(self, token_provider, http_client=None, clock=lambda: datetime.now(UTC)):
        self.session = PinterestApiV5Session(token_provider, http_client, clock)

    def read_daily_pin_metrics(self, provider_pin_id: str, start_date, end_date) -> list[dict]:
        if not str(provider_pin_id).isdigit():
            raise ValueError("Invalid provider Pin ID")
        response = self.session.request(
            "GET",
            f"/pins/{provider_pin_id}/analytics",
            params={
                "start_date": start_date.isoformat(),
                "end_date": end_date.isoformat(),
                "metric_types": ",".join(self.METRICS),
                "app_types": "ALL",
                "split_field": "NO_SPLIT",
            },
        )
        if response.status_code == 429:
            raise PinterestRateLimited(self.session.retry_after(response))
        if response.status_code != 200:
            raise ValueError(f"Pin analytics unavailable (HTTP {response.status_code})")
        body = response.json()
        daily = (body.get("all") or {}).get("daily_metrics") or []
        rows = []
        for item in daily[:400]:
            metrics = item.get("metrics") or {}
            if item.get("data_status") not in (None, "READY"):
                continue
            rows.append(
                {
                    "date": str(item.get("date"))[:10],
                    "impressions": _metric(metrics, "IMPRESSION"),
                    "saves": _metric(metrics, "SAVE"),
                    "outbound_clicks": _metric(metrics, "OUTBOUND_CLICK"),
                    "pin_clicks": _metric(metrics, "PIN_CLICK"),
                }
            )
        return rows


class PinterestRateLimited(ValueError):
    def __init__(self, retry_after_seconds: int | None):
        super().__init__("Pinterest rate limit")
        self.retry_after_seconds = retry_after_seconds


def _metric(metrics: dict, name: str) -> int | None:
    value = metrics.get(name)
    return int(value) if isinstance(value, (int, float)) and value >= 0 else None
