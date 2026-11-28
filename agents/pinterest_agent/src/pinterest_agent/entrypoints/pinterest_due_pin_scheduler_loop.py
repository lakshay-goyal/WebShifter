"""Scheduler process for every bound tenant: due Pins, product events, nightly analytics.

Run ``python -m pinterest_agent.scheduler --connections /private/service-connections.json``
(``--once`` for cron/systemd timers). A per-tenant file lock keeps two scheduler processes
from overlapping; publication claims are atomic in SQLite, so an overlapping HTTP trigger
cannot double-publish either. Each cycle writes a heartbeat that ``/health`` reports.
"""

import argparse
import fcntl
import logging
import signal
import time
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path

from pinterest_agent.http_service.idempotent_operation_repository import (
    PinterestHttpOperationRepository,
)
from pinterest_agent.http_service.tenant_connection_configuration import (
    PinterestServiceConfiguration,
)
from pinterest_agent.observability.structured_json_logging import (
    configure_json_logging,
    log_event,
)

LOGGER = logging.getLogger("pinterest_agent.scheduler")


@contextmanager
def tenant_scheduler_lock(state_directory: Path):
    state_directory.mkdir(parents=True, exist_ok=True)
    with open(state_directory / "scheduler.lock", "w") as handle:
        try:
            fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            yield False
            return
        try:
            yield True
        finally:
            fcntl.flock(handle, fcntl.LOCK_UN)


def run_scheduler_cycle_for_all_tenants(configuration, service_builder=None, now=None) -> list:
    from pinterest_agent.http_service.tenant_marketing_application_service import (
        TenantMarketingApplicationService,
    )

    builder = service_builder or TenantMarketingApplicationService
    results = []
    for binding in configuration.tenants:
        with tenant_scheduler_lock(binding.state_directory) as acquired:
            if not acquired:
                results.append({"tenant_id": binding.tenant_id, "status": "locked"})
                continue
            try:
                store = PinterestHttpOperationRepository(binding.state_directory)
                results.append(
                    builder(binding, store).run_scheduler_cycle(now or datetime.now(UTC), "loop")
                )
            except Exception as error:  # noqa: BLE001 - one tenant never stops the others
                log_event(
                    LOGGER,
                    "scheduler_tenant_failed",
                    tenant_id=binding.tenant_id,
                    error=type(error).__name__,
                )
                results.append({"tenant_id": binding.tenant_id, "status": "failed"})
    return results


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="Publish approved due Pins on schedule")
    parser.add_argument("--connections", required=True, type=Path)
    parser.add_argument("--interval", type=int, default=60, help="Seconds between cycles")
    parser.add_argument("--once", action="store_true", help="Run one cycle and exit")
    args = parser.parse_args(argv)
    configure_json_logging()
    stopping = {"value": False}

    def stop(*_):
        stopping["value"] = True

    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)
    while True:
        configuration = PinterestServiceConfiguration.load_from_json_file(args.connections)
        run_scheduler_cycle_for_all_tenants(configuration)
        if args.once or stopping["value"]:
            return 0
        deadline = time.monotonic() + max(10, args.interval)
        while time.monotonic() < deadline and not stopping["value"]:
            time.sleep(1)
        if stopping["value"]:
            return 0


if __name__ == "__main__":
    raise SystemExit(main())
