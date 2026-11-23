"""Fixed tenant/role endpoints; no arbitrary CLI, file paths, provider URLs or credentials."""

import argparse
import hmac
import re
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse

from .idempotent_operation_repository import PinterestHttpOperationRepository
from .tenant_connection_configuration import PinterestServiceConfiguration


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
            return {"status": "ok", "protocol": "pinterest-agent-bridge-v1"}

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

    parser = argparse.ArgumentParser(
        description="Serve authenticated Pinterest plugin operations behind HTTPS"
    )
    parser.add_argument("--connections", required=True, type=Path)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8093)
    args = parser.parse_args()
    config = PinterestServiceConfiguration.load_from_json_file(args.connections)
    uvicorn.run(
        PinterestAgentHttpApplicationFactory(config).create_http_application(),
        host=args.host,
        port=args.port,
    )
