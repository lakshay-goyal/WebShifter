"""Fixed tenant/role endpoints; no arbitrary CLI, file paths, provider URLs or credentials."""

import argparse
import hmac
import logging
import re
from pathlib import Path

from fastapi import BackgroundTasks, FastAPI, HTTPException, Request
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse

from ..observability.structured_json_logging import log_event
from .idempotent_operation_repository import PinterestHttpOperationRepository
from .tenant_connection_configuration import PinterestServiceConfiguration

LOGGER = logging.getLogger("pinterest_agent.http")


class PinterestAgentHttpApplicationFactory:
    def __init__(self, configuration, service_builder=None):
        self.configuration = configuration
        self.service_builder = service_builder

    def create_http_application(self):
        from .tenant_marketing_application_service import TenantMarketingApplicationService

        builder = self.service_builder or TenantMarketingApplicationService
        bindings = {entry.tenant_id: entry for entry in self.configuration.tenants}
        stores = {
            tenant: PinterestHttpOperationRepository(binding.state_directory)
            for tenant, binding in bindings.items()
        }
        app = FastAPI(
            title="Pinterest agent boilerplate bridge",
            docs_url=None,
            redoc_url=None,
            openapi_url=None,
        )

        @app.middleware("http")
        async def protect_body_and_cache(request, call_next):
            if request.method == "POST":
                body = bytearray()
                async for chunk in request.stream():
                    body.extend(chunk)
                    if len(body) > 250000:
                        return JSONResponse({"detail": "Request too large"}, status_code=413)
                request._body = bytes(body)
            response = await call_next(request)
            response.headers["Cache-Control"] = "private, no-store"
            response.headers["X-Content-Type-Options"] = "nosniff"
            return response

        def authorize(request, tenant, operator=False):
            binding = bindings.get(tenant)
            if binding is None:
                raise HTTPException(404, "Unknown tenant")
            supplied = request.headers.get("authorization", "")
            roles = ("operator",) if operator else ("viewer", "operator")
            if not any(
                hmac.compare_digest(
                    supplied.encode(), f"Bearer {binding.read_role_token(role)}".encode()
                )
                for role in roles
            ):
                raise HTTPException(403, "Tenant role authorization required")
            return binding

        @app.get("/health")
        def health():
            """Non-sensitive readiness: DB writability, token status and scheduler heartbeat."""
            checks, failing, degraded = [], False, False
            for index, (tenant, binding) in enumerate(bindings.items()):
                store = stores[tenant]
                try:
                    service = builder(binding, store)
                    check = (
                        service.check_health()
                        if hasattr(service, "check_health")
                        else (store.check_writable() or {"database": "writable"})
                    )
                except Exception:  # noqa: BLE001 - health must not leak details
                    check, failing = {"database": "unavailable"}, True
                if check.get("publication_mode") == "live" and check.get("token_status") in (
                    "missing",
                    "expired",
                    "refresh_failed",
                ):
                    degraded = True
                if check.get("scheduler_enabled") and check.get("scheduler_status") != "ok":
                    degraded = True
                checks.append({"tenant": index + 1, **check})
            status = "failing" if failing else ("degraded" if degraded else "ok")
            return JSONResponse(
                {"status": status, "protocol": "pinterest-agent-bridge-v1", "tenants": checks},
                status_code=503 if failing else 200,
            )

        def run_service_read(binding, tenant, method, *args):
            try:
                return jsonable_encoder(getattr(builder(binding, stores[tenant]), method)(*args))
            except (ValueError, OSError, AttributeError):
                raise HTTPException(
                    409, "Agent state unavailable; inspect server configuration"
                ) from None

        @app.get("/v1/tenants/{tenant}/token-health")
        def token_health(tenant: str, request: Request):
            return run_service_read(authorize(request, tenant), tenant, "read_token_health")

        @app.get("/v1/tenants/{tenant}/analytics")
        def analytics(tenant: str, request: Request):
            return run_service_read(authorize(request, tenant), tenant, "read_analytics")

        @app.get("/v1/tenants/{tenant}/events")
        def telemetry_events(tenant: str, request: Request, after: int = 0, limit: int = 500):
            return run_service_read(
                authorize(request, tenant), tenant, "read_events", max(after, 0), limit
            )

        def process_events_when_idle(binding, tenant):
            store = stores[tenant]
            if not store.mutation_lock.acquire(blocking=False):
                return  # The scheduler cycle will process the inbox.
            try:
                from datetime import UTC, datetime

                builder(binding, store).process_pending_product_events(datetime.now(UTC))
            except Exception:  # noqa: BLE001 - events stay pending for the scheduler
                LOGGER.warning("product_event_processing_deferred")
            finally:
                store.mutation_lock.release()

        @app.post("/v1/tenants/{tenant}/events/product", status_code=202)
        def product_event(
            tenant: str, payload: dict, request: Request, background: BackgroundTasks
        ):
            binding = authorize(request, tenant, True)
            try:
                result = builder(binding, stores[tenant]).accept_product_event(payload)
            except (ValueError, OSError, AttributeError):
                raise HTTPException(409, "Invalid or conflicting product event") from None
            log_event(LOGGER, "product_event_received", tenant_id=tenant, **result)
            if result.get("accepted"):
                background.add_task(process_events_when_idle, binding, tenant)
            return result

        @app.post("/v1/tenants/{tenant}/scheduler/run")
        def run_scheduler(tenant: str, request: Request):
            binding = authorize(request, tenant, True)
            store = stores[tenant]
            if not store.mutation_lock.acquire(blocking=False):
                raise HTTPException(409, "Another tenant operation is running; retry shortly")
            try:
                return jsonable_encoder(builder(binding, store).run_scheduler_cycle(trigger="http"))
            except (ValueError, OSError, AttributeError):
                raise HTTPException(409, "Scheduler cycle unavailable; inspect state") from None
            finally:
                store.mutation_lock.release()

        @app.post("/v1/tenants/{tenant}/oauth")
        def install_oauth(tenant: str, payload: dict, request: Request):
            """Write-only: tokens are stored encrypted and never returned; health is."""
            binding = authorize(request, tenant, True)
            try:
                health = builder(binding, stores[tenant]).install_oauth_grant(payload)
            except (ValueError, OSError, AttributeError):
                raise HTTPException(409, "Pinterest authorization could not be stored") from None
            log_event(LOGGER, "oauth_grant_installed", tenant_id=tenant, status=health["status"])
            return health

        @app.get("/v1/tenants/{tenant}/dashboard")
        def dashboard(tenant: str, request: Request):
            binding = authorize(request, tenant)
            try:
                return jsonable_encoder(builder(binding, stores[tenant]).read_dashboard())
            except (ValueError, OSError):
                raise HTTPException(
                    409, "Agent state unavailable; inspect server configuration"
                ) from None

        @app.get("/v1/tenants/{tenant}/reports/{report_id}")
        def read_saved_report(tenant: str, report_id: str, request: Request):
            authorize(request, tenant)
            if not re.fullmatch(r"[a-f0-9]{20}", report_id):
                raise HTTPException(404, "Report not found")
            value = stores[tenant].get_value("report:" + report_id)
            if value is None:
                raise HTTPException(404, "Report not found")
            return value

        @app.post("/v1/tenants/{tenant}/commands/{command}")
        def command_endpoint(tenant: str, command: str, payload: dict, request: Request):
            binding = authorize(request, tenant, True)
            key = request.headers.get("idempotency-key", "")
            if not re.fullmatch(r"[A-Za-z0-9_-]{16,100}", key):
                raise HTTPException(400, "Provide an operation idempotency key")
            store = stores[tenant]
            if not store.mutation_lock.acquire(blocking=False):
                raise HTTPException(409, "Another tenant operation is running; refresh status")
            try:
                try:
                    service = builder(binding, store)
                    service.validate_command(command, payload)
                    previous = store.claim_command(key, command, payload)
                    if previous is not None:
                        return previous
                except (ValueError, OSError):
                    raise HTTPException(
                        409,
                        "Invalid, conflicting or uncertain command; "
                        "refresh dashboard before retrying",
                    ) from None
                try:
                    result = {
                        "ok": True,
                        "result": jsonable_encoder(service.execute_command(command, payload)),
                    }
                except (ValueError, OSError):
                    # A completed rejection is replayable as a rejection, never a fresh submission.
                    result = {
                        "ok": False,
                        "message": (
                            "Operation rejected. Refresh state and inspect configured "
                            "evidence, schedule and policy."
                        ),
                    }
                except Exception:
                    # Preserve running state so interrupted operations never replay.
                    raise HTTPException(
                        409, "Operation outcome is uncertain; inspect state before further action"
                    ) from None
                store.finish_command(key, result)
                return result
            finally:
                store.mutation_lock.release()

        return app


def main():
    import uvicorn

    from ..observability.structured_json_logging import (
        UVICORN_LOG_CONFIG,
        configure_json_logging,
    )

    parser = argparse.ArgumentParser(
        description="Serve authenticated Pinterest plugin operations behind HTTPS"
    )
    parser.add_argument("--connections", required=True, type=Path)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8093)
    args = parser.parse_args()
    configure_json_logging()
    config = PinterestServiceConfiguration.load_from_json_file(args.connections)
    uvicorn.run(
        PinterestAgentHttpApplicationFactory(config).create_http_application(),
        host=args.host,
        port=args.port,
        log_config=UVICORN_LOG_CONFIG,
        proxy_headers=True,
        forwarded_allow_ips="127.0.0.1",
        workers=1,
    )
