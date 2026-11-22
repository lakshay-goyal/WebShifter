"""Tenant-authenticated CRM API and signature-verified provider callbacks."""

from __future__ import annotations

import hmac
from datetime import UTC, datetime
from html import escape
from typing import Literal

from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.responses import HTMLResponse, JSONResponse
from pydantic import AwareDatetime, Field

from .config import ConfigLoader, EnvironmentSecrets, ServiceConfig
from .delivery import RecipientLinkBuilder
from .domain import CampaignBrief, Record, Snapshot
from .events import ProviderEventService
from .factories import ApplicationFactory


class DraftRequest(Record):
    brief: CampaignBrief
    customer_ids: list[str] = Field(min_length=1, max_length=10000)
    scheduled_at: AwareDatetime | None = None


class ReviewRequest(Record):
    cadence: Literal["daily", "weekly", "monthly"] = "daily"


class ApprovalRequest(Record):
    actor: str = Field(min_length=1, max_length=200)


class PremiumAPI:
    def __init__(self, config: ServiceConfig, factory: ApplicationFactory | None = None):
        self.config = config
        self.factory = factory or ApplicationFactory(config)
        self.secrets = EnvironmentSecrets()
        self.events = ProviderEventService(self.factory.repository)
        self.app = FastAPI(
            title="Email Agent Premium", version="0.1.0", docs_url=None, redoc_url=None
        )
        self._routes()

    def authorize(self, tenant_id: str, authorization: str | None, *, operator: bool = False):
        try:
            tenant = self.config.tenant(tenant_id)
        except ValueError:
            raise HTTPException(404, "tenant not found") from None
        supplied = (
            authorization[7:] if authorization and authorization.startswith("Bearer ") else ""
        )
        candidates = [self.secrets.optional(tenant.api_token_env)]
        if not operator:
            candidates.append(self.secrets.optional(tenant.read_token_env))
        if not supplied or not any(
            token and hmac.compare_digest(supplied, token) for token in candidates
        ):
            raise HTTPException(401, "valid tenant credential required")
        return tenant

    def is_operator(self, tenant_id: str, authorization: str | None) -> bool:
        tenant = self.config.tenant(tenant_id)
        token = self.secrets.optional(tenant.api_token_env)
        supplied = (
            authorization[7:] if authorization and authorization.startswith("Bearer ") else ""
        )
        return bool(token and supplied and hmac.compare_digest(token, supplied))

    def preference_identity(self, tenant_id: str, token: str) -> tuple[str, list[str]]:
        try:
            config = self.config.tenant(tenant_id)
            signer = RecipientLinkBuilder(self.secrets.require(config.link_secret_env))
            actual_tenant, recipient_key = signer.verify(token)
            if actual_tenant != tenant_id:
                raise ValueError("tenant mismatch")
            raw = self.factory.repository.get(tenant_id, "snapshot", "latest")
            snapshot = (
                self.factory.repository.enrich_snapshot(Snapshot.model_validate(raw))
                if raw
                else None
            )
            customers = (
                [
                    customer.id
                    for customer in snapshot.customers
                    if customer.email
                    and hmac.compare_digest(signer.recipient_key(customer.email), recipient_key)
                ]
                if snapshot
                else []
            )
            if not customers:
                raise ValueError("recipient unavailable")
            return recipient_key, customers
        except ValueError:
            raise HTTPException(400, "invalid or unavailable preference link") from None

    def _routes(self) -> None:
        app = self.app
        from .plugin_api import PremiumPluginRouter

        app.include_router(PremiumPluginRouter(self).router)

        @app.exception_handler(ValueError)
        async def invalid_request(request, error):
            return JSONResponse(status_code=400, content={"detail": "request failed validation"})

        @app.middleware("http")
        async def private_responses(request: Request, call_next):
            response = await call_next(request)
            response.headers["Cache-Control"] = "no-store"
            response.headers["Referrer-Policy"] = "no-referrer"
            response.headers["X-Content-Type-Options"] = "nosniff"
            return response

        @app.get("/healthz")
        def health():
            return {"status": "ok"}

        @app.get("/v1/tenants/{tenant_id}/reports")
        def reports(tenant_id: str, authorization: str | None = Header(default=None)):
            self.authorize(tenant_id, authorization)
            records = self.factory.repository.list(tenant_id, "report")
            return [
                {
                    "id": item["id"],
                    "cadence": item["cadence"],
                    "period": item["analysis"]["period"],
                    "metrics": item["analysis"]["metrics"],
                }
                for item in records
            ]

        @app.get("/v1/tenants/{tenant_id}/reports/{report_id}")
        def report(
            tenant_id: str, report_id: str, authorization: str | None = Header(default=None)
        ):
            self.authorize(tenant_id, authorization)
            record = self.factory.repository.get(tenant_id, "report", report_id)
            if not record:
                raise HTTPException(404, "report not found")
            # Filesystem paths are operational details and stay outside the CRM payload.
            from .bridge_services import ReportAccessProjector

            return ReportAccessProjector().project(
                record, operator=self.is_operator(tenant_id, authorization)
            )

        @app.get("/v1/tenants/{tenant_id}/operations")
        def operations(tenant_id: str, authorization: str | None = Header(default=None)):
            self.authorize(tenant_id, authorization)
            rows = self.factory.repository.outbox(tenant_id)
            counts = {
                status: sum(row["status"] == status for row in rows)
                for status in {row["status"] for row in rows}
            }
            drafts = self.factory.repository.list(tenant_id, "draft")
            return {
                "outbox": counts,
                "drafts": len(drafts),
                "pending_approvals": sum(draft["status"] == "draft" for draft in drafts),
                "ai_usage": self.factory.repository.list(tenant_id, "ai_budget"),
            }

        @app.post("/v1/tenants/{tenant_id}/run")
        def review(
            tenant_id: str, body: ReviewRequest, authorization: str | None = Header(default=None)
        ):
            self.authorize(tenant_id, authorization, operator=True)
            return self.factory.build(tenant_id).reviews.run(body.cadence, datetime.now(UTC))

        @app.post("/v1/tenants/{tenant_id}/campaigns")
        def draft(
            tenant_id: str, body: DraftRequest, authorization: str | None = Header(default=None)
        ):
            self.authorize(tenant_id, authorization, operator=True)
            return self.factory.build(tenant_id).campaigns.draft(
                body.brief, body.customer_ids, datetime.now(UTC), body.scheduled_at
            )

        @app.get("/v1/tenants/{tenant_id}/campaigns/{draft_id}")
        def campaign(
            tenant_id: str, draft_id: str, authorization: str | None = Header(default=None)
        ):
            self.authorize(tenant_id, authorization, operator=True)
            return self.factory.build(tenant_id).campaigns.get(draft_id)

        @app.post("/v1/tenants/{tenant_id}/campaigns/{draft_id}/approve")
        def approve(
            tenant_id: str,
            draft_id: str,
            body: ApprovalRequest,
            authorization: str | None = Header(default=None),
        ):
            self.authorize(tenant_id, authorization, operator=True)
            application = self.factory.build(tenant_id)
            digest = application.approvals.approve(
                application.campaigns.get(draft_id), body.actor, datetime.now(UTC)
            )
            return {"digest": digest}

        @app.post("/v1/tenants/{tenant_id}/campaigns/{draft_id}/queue")
        def queue(tenant_id: str, draft_id: str, authorization: str | None = Header(default=None)):
            self.authorize(tenant_id, authorization, operator=True)
            return {
                "new_messages": self.factory.build(tenant_id).campaigns.queue(
                    draft_id, datetime.now(UTC)
                )
            }

        @app.post("/v1/tenants/{tenant_id}/campaigns/{draft_id}/cancel")
        def cancel(tenant_id: str, draft_id: str, authorization: str | None = Header(default=None)):
            self.authorize(tenant_id, authorization, operator=True)
            self.factory.build(tenant_id).campaigns.cancel(draft_id)
            return {"status": "cancelled"}

        @app.post("/v1/tenants/{tenant_id}/worker")
        def worker(tenant_id: str, authorization: str | None = Header(default=None)):
            self.authorize(tenant_id, authorization, operator=True)
            return self.factory.build(tenant_id).worker.run(datetime.now(UTC))

        @app.post("/v1/webhooks/resend/{tenant_id}")
        async def resend_webhook(tenant_id: str, request: Request):
            from standardwebhooks import Webhook

            try:
                config = self.config.tenant(tenant_id)
            except ValueError:
                raise HTTPException(404, "tenant not found") from None
            body = bytearray()
            async for chunk in request.stream():
                body.extend(chunk)
                if len(body) > 256_000:
                    raise HTTPException(413, "webhook body too large")
            try:
                secret = self.secrets.require(config.webhook_secret_env)
                payload = Webhook(secret).verify(bytes(body), dict(request.headers))
                event_id = request.headers["webhook-id"]
                if len(event_id) > 200:
                    raise ValueError("invalid event identifier")
            except Exception:  # noqa: BLE001 - auth errors must share a credential-free response
                raise HTTPException(401, "webhook verification failed") from None
            return {"status": self.events.ingest(tenant_id, event_id, payload)}

        @app.get("/v1/unsubscribe/{tenant_id}", response_class=HTMLResponse)
        def unsubscribe_page(tenant_id: str, token: str):
            self.preference_identity(tenant_id, token)
            return (
                '<!doctype html><meta charset="utf-8"><title>Email preferences</title>'
                "<h1>Email preferences</h1><p>Stop promotional emails from this store.</p>"
                '<form method="post"><input type="hidden" name="confirmation" value="yes">'
                '<button type="submit">Unsubscribe</button></form>'
            )

        @app.post("/v1/unsubscribe/{tenant_id}")
        def unsubscribe(tenant_id: str, token: str):
            _, customers = self.preference_identity(tenant_id, token)
            for customer_id in customers:
                self.factory.repository.suppress(tenant_id, customer_id, "unsubscribed")
            return {"status": "unsubscribed"}

        @app.get("/v1/preferences/{tenant_id}", response_class=HTMLResponse)
        def preferences(tenant_id: str, token: str):
            _, customers = self.preference_identity(tenant_id, token)
            suppressed = any(
                self.factory.repository.get(tenant_id, "suppression", item) for item in customers
            )
            return (
                '<!doctype html><meta charset="utf-8"><title>Email preferences</title>'
                "<h1>Email preferences</h1><p>Marketing status: "
                + ("unsubscribed" if suppressed else "managed by your store consent settings")
                + '</p><a href="/v1/unsubscribe/'
                + escape(tenant_id)
                + "?token="
                + escape(token)
                + '">Stop promotional emails</a>'
            )


def create_api(config_path: str) -> FastAPI:
    return PremiumAPI(ConfigLoader().load(config_path)).app
