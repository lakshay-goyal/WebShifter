"""Time windows."""

from __future__ import annotations

from datetime import UTC, datetime

from pydantic import AwareDatetime, model_validator

from whatsapp_agent_premium.data_models.validated_model_base import ValidatedDataModel


def get_current_utc_time() -> datetime:
    return datetime.now(UTC)


class TimeWindow(ValidatedDataModel):
    """A timezone-aware interval including start and excluding end."""

    start: AwareDatetime
    end: AwareDatetime

    @model_validator(mode="after")
    def validate_chronological_time_window(self):
        if self.start >= self.end:
            raise ValueError("Window start must precede end")
        return self

    def contains_timestamp(self, timestamp: datetime) -> bool:
        """Return whether a timestamp is at or after start and strictly before end."""
        return self.start <= timestamp < self.end
