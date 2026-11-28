"""Nightly pull of organic metrics for Pins this service published (live mode only)."""

from datetime import timedelta

from pinterest_agent.infrastructure_adapters.pinterest_api_v5_pin_publisher import (
    PinterestRateLimited,
    PinterestTokenUnavailable,
)


class PinAnalyticsCollectionService:
    def __init__(self, configuration, repository, analytics_reader, analytics_repository):
        self.configuration = configuration
        self.repository = repository
        self.analytics_reader = analytics_reader
        self.analytics_repository = analytics_repository

    def collect_published_pin_analytics(self, now, max_pins: int = 200) -> dict:
        if self.configuration.publication_mode != "live" or self.analytics_reader is None:
            return {"status": "skipped", "reason": "Analytics need live publication mode."}
        tenant = self.configuration.merchant.tenant_id
        end = now.date()
        start = end - timedelta(days=self.configuration.analytics_lookback_days)
        pulled, failed = 0, []
        for pin in self.repository.list_published_pins(tenant)[:max_pins]:
            try:
                rows = self.analytics_reader.read_daily_pin_metrics(
                    pin["provider_pin_id"], start, end
                )
            except PinterestRateLimited as error:
                return {
                    "status": "rate_limited",
                    "pins_pulled": pulled,
                    "retry_after_seconds": error.retry_after_seconds,
                }
            except PinterestTokenUnavailable as error:
                return {"status": "token_unavailable", "pins_pulled": pulled, "message": str(error)}
            except (ValueError, OSError) as error:
                failed.append({"pin_id": pin["pin_id"], "message": str(error)[:200]})
                continue
            self.analytics_repository.save_daily_metrics(
                tenant, pin["pin_id"], pin["provider_pin_id"], pin["product_id"], rows, now
            )
            pulled += 1
        return {"status": "complete", "pins_pulled": pulled, "failed": failed}
