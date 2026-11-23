"""Audit logging and tracing."""

from __future__ import annotations

import hashlib
import json
import logging
from contextlib import contextmanager
from typing import ClassVar
from uuid import uuid4

from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import TracerProvider

from whatsapp_agent_premium.data_models.time_windows import get_current_utc_time
from whatsapp_agent_premium.persistence.tenant_repository_contract import TenantRecordRepository


class AuditLoggingAndTracingService:
    """Save allowlisted operational audit records and create OpenTelemetry trace spans."""

    fields: ClassVar[set[str]] = {
        "tenant_id",
        "event_id",
        "workflow_id",
        "run_id",
        "message_id",
        "campaign_id",
        "status",
        "count",
        "cadence",
        "code",
        "duration_ms",
    }

    def __init__(self, repository: TenantRecordRepository, span_processor=None):
        self.repository = repository
        self.logger = logging.getLogger("whatsapp_premium")
        self.provider = TracerProvider(
            resource=Resource.create({"service.name": "whatsapp-premium"})
        )
        if span_processor:
            self.provider.add_span_processor(span_processor)
        self.tracer = self.provider.get_tracer("whatsapp_agent_premium")

    def record_audit_event(self, tenant_id: str, operation: str, **metadata):
        """Save and log only allowlisted operational metadata, without customer bodies or secrets."""
        clean = {key: value for key, value in metadata.items() if key in self.fields}
        # IDs can be supplied by upstream systems. Hash instead of persisting
        # arbitrary source strings which could contain PII or log injection.
        for key in ("event_id", "message_id", "workflow_id"):
            if key in clean:
                clean[key] = hashlib.sha256(str(clean[key]).encode()).hexdigest()[:20]
        item = {
            "id": str(uuid4()),
            "tenant_id": tenant_id,
            "operation": operation,
            "at": get_current_utc_time().isoformat(),
            **clean,
        }
        self.repository.save_tenant_record(tenant_id, "audit", item["id"], item)
        self.logger.info(json.dumps(item, default=str))

    @contextmanager
    def trace_operation(self, tenant_id: str, operation: str, **metadata):
        """Create a trace span around a named operation and attach safe correlation metadata."""
        with self.tracer.start_as_current_span(operation) as span:
            span.set_attribute("tenant_id", tenant_id)
            for key, value in metadata.items():
                if key in self.fields and value is not None:
                    if key in {"message_id", "event_id", "workflow_id"}:
                        value = hashlib.sha256(str(value).encode()).hexdigest()[:20]
                    span.set_attribute(key, str(value))
            yield span
