"""Bounded exponential backoff with jitter that never retries sooner than Retry-After."""

import random
from datetime import datetime, timedelta


class RateLimitRetryPolicy:
    def __init__(
        self,
        max_attempts: int = 6,
        base_seconds: int = 60,
        max_seconds: int = 3600,
        random_source: random.Random | None = None,
    ):
        self.max_attempts = max_attempts
        self.base_seconds = base_seconds
        self.max_seconds = max_seconds
        self.random_source = random_source or random.Random()

    def calculate_delay_seconds(self, attempt: int, retry_after_seconds: int | None) -> int:
        """``attempt`` is the 1-based count of rate-limited attempts including this one."""
        exponential = min(self.max_seconds, self.base_seconds * 2 ** max(0, attempt - 1))
        # Full jitter on the upper half keeps parallel tenants from retrying in lockstep.
        jittered = exponential / 2 + self.random_source.uniform(0, exponential / 2)
        return int(max(retry_after_seconds or 0, min(self.max_seconds, jittered)))

    def schedule_next_attempt(
        self,
        attempt: int,
        retry_after_seconds: int | None,
        now: datetime,
        expires_at: datetime,
    ) -> datetime | None:
        """Return the next attempt time, or None when retries are exhausted."""
        if attempt >= self.max_attempts:
            return None
        next_attempt = now + timedelta(
            seconds=self.calculate_delay_seconds(attempt, retry_after_seconds)
        )
        return next_attempt if next_attempt < expires_at else None


def parse_retry_after_seconds(value: str | None, now: datetime) -> int | None:
    """Parse delta-seconds or an HTTP-date Retry-After header, bounded to one day."""
    if not value:
        return None
    value = value.strip()
    if value.isdigit():
        return min(int(value), 86400)
    from email.utils import parsedate_to_datetime

    try:
        moment = parsedate_to_datetime(value)
    except (TypeError, ValueError):
        return None
    if moment.tzinfo is None:
        return None
    return max(0, min(int((moment - now).total_seconds()), 86400))
