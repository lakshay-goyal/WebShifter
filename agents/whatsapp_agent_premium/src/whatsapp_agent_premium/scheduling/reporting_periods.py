"""Reporting periods."""

from __future__ import annotations

from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from whatsapp_agent_premium.data_models.time_windows import TimeWindow


class CompletedReportingPeriodCalculator:
    def calculate_previous_completed_reporting_period(
        self, cadence: str, now: datetime, timezone: str
    ) -> TimeWindow:
        """Return the previous full day, seven complete days, or prior calendar month in the client timezone."""
        end = now.astimezone(ZoneInfo(timezone)).replace(hour=0, minute=0, second=0, microsecond=0)
        if cadence == "monthly":
            end = end.replace(day=1)
            start = (end - timedelta(days=1)).replace(day=1)
        elif cadence == "weekly":
            start = end - timedelta(days=7)
        elif cadence == "daily":
            start = end - timedelta(days=1)
        else:
            raise ValueError("Unsupported cadence")
        return TimeWindow(start=start, end=end)
