"""Durable delivery of aggregate operational reports to tenant-configured recipients."""

from __future__ import annotations

import hashlib
import html
import re
from collections import Counter
from datetime import datetime
from email.utils import getaddresses
from typing import Any, Protocol

from .ai.services import AggregateProjection
from .delivery import BrandedEmailRenderer, DeliveryRejected, DeliveryUncertain
from .domain import Analysis, Envelope, Finding, InsightBundle, Segment, TenantConfig
from .ports import DeliveryProvider, ReportRenderer
from .reporting import MarkdownReportRenderer


class ReportRepository(Protocol):
    """Only the persistence operations this feature needs."""

    def get(self, tenant: str, kind: str, identifier: str) -> dict[str, Any] | None: ...
    def put(self, tenant: str, kind: str, identifier: str, data: dict[str, Any]) -> None: ...
    def claim_job(self, tenant: str, identifier: str, now: datetime) -> bool: ...
    def finish_job(self, tenant: str, identifier: str, result: dict[str, Any]) -> None: ...


class OperationalReportProjection:
    """Exclude contact lists and arbitrary source prose from emailed reports."""

    email_pattern = re.compile(
        r"[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9.-]+\.[A-Z]{2,}", re.IGNORECASE
    )

    def project(
        self, analysis: Analysis, insights: InsightBundle
    ) -> tuple[Analysis, InsightBundle]:
        aggregate = AggregateProjection().project(analysis)
        identifiers = {
            identifier for segment in analysis.segments for identifier in segment.customer_ids
        }
        identifiers.update(analysis.recommendations)
        safe_analysis = analysis.model_copy(
            update={
                "metrics": aggregate["metrics"],
                "previous_metrics": aggregate["previous_metrics"],
                "changes": aggregate["changes"],
                "campaigns": aggregate["campaigns"],
                "recommendations": {},
                "segments": [
                    Segment(
                        name=item["label"],
                        customer_ids=[""] * item["count"],
                        description="Observed audience count; contact details omitted.",
                    )
                    for item in aggregate["segments"]
                ],
                "findings": [
                    Finding(
                        code=finding.code
                        if finding.code in AggregateProjection.known_findings
                        else "other_finding",
                        severity=finding.severity,
                        detail="Review the corresponding operational finding in the authenticated dashboard.",
                    )
                    for finding in analysis.findings
                ],
                "limitations": aggregate["measurement_contract"] + aggregate["limitations"],
            }
        )

        def redact(value: Any) -> Any:
            if isinstance(value, str):
                result = self.email_pattern.sub("[contact omitted]", value)
                for identifier in sorted(identifiers, key=len, reverse=True):
                    if identifier:
                        result = re.sub(
                            r"(?<!\w)" + re.escape(identifier) + r"(?!\w)",
                            "[customer omitted]",
                            result,
                        )
                return result
            if isinstance(value, dict):
                return {key: redact(child) for key, child in value.items()}
            if isinstance(value, list):
                return [redact(child) for child in value]
            return value

        if insights.model in {"offline", "deterministic"}:
            safe_insights = InsightBundle(
                summary="Deterministic operational report. No OpenAI interpretation was run.",
                next_actions=[
                    "Review the computed metrics, unknown coverage and operational findings."
                ],
                limitations=["AI hypotheses and recommendations were not generated."],
                model=insights.model,
            )
        else:
            safe_insights = InsightBundle.model_validate(redact(insights.model_dump(mode="json")))
        return safe_analysis, safe_insights


class ReportEmailService:
    """A service report is not a marketing campaign and never accepts arbitrary recipients.

    The job lease prevents concurrent senders. A durable 'submitting' receipt is
    written before calling the transport. After any ambiguous failure or crash,
    later invocations hold the receipt for manual reconciliation, even after the
    lease expires. Provider idempotency is supplemental, not the replay mechanism.
    """

    terminal_states = frozenset({"accepted", "dry_run", "rejected", "uncertain"})

    def __init__(
        self,
        config: TenantConfig,
        repository: ReportRepository,
        provider: DeliveryProvider,
        renderer: ReportRenderer | None = None,
    ):
        self.config = config
        self.repository = repository
        self.provider = provider
        self.renderer = renderer if renderer is not None else MarkdownReportRenderer()
        self.projection = OperationalReportProjection()

    def send(self, report_id: str, now: datetime) -> dict[str, Any]:
        if now.tzinfo is None:
            raise ValueError("report email time must include timezone")
        recipients = self._recipients()
        if not recipients:
            return {"status": "no_recipients", "counts": {}, "recipients": {}}
        dry_run = bool(getattr(self.provider, "is_dry_run", False))
        if not dry_run and not self.config.live_sending:
            raise ValueError("live report email requires live_sending=true")
        BrandedEmailRenderer._mailbox(self.config.sender)
        if self.config.reply_to:
            BrandedEmailRenderer._mailbox(self.config.reply_to)
        stored = self.repository.get(self.config.id, "report", report_id)
        if stored is None:
            raise ValueError("unknown report")
        analysis = Analysis.model_validate(stored["analysis"])
        insights = InsightBundle.model_validate(stored["insights"])
        if analysis.tenant_id != self.config.id:
            raise ValueError("report tenant mismatch")
        safe_analysis, safe_insights = self.projection.project(analysis, insights)
        markdown = self.renderer.render(safe_analysis, safe_insights)
        if len(markdown) > 500_000:
            raise ValueError("report exceeds email size budget")
        subject = f"{self.config.name}: email performance {analysis.period.end.date().isoformat()}"
        if re.search(r"[\r\n]", subject):
            raise ValueError("report subject contains an invalid header character")
        subject = subject[:200]
        results: dict[str, str] = {}
        for recipient in recipients:
            recipient_hash = hashlib.sha256(recipient.casefold().encode()).hexdigest()
            identity = hashlib.sha256(
                f"{self.config.id}:{report_id}:{recipient_hash}".encode()
            ).hexdigest()
            job_id = f"report-email:{report_id}:{recipient_hash}"
            existing = self.repository.get(self.config.id, "report_receipt", identity)
            if existing and existing.get("status") in self.terminal_states:
                results[recipient_hash] = existing["status"]
                continue
            if not self.repository.claim_job(self.config.id, job_id, now):
                results[recipient_hash] = "already_claimed"
                continue
            if existing and existing.get("status") == "submitting":
                result = {
                    **existing,
                    "status": "uncertain",
                    "detail": "Previous process stopped during submission; reconcile manually",
                }
                self.repository.put(self.config.id, "report_receipt", identity, result)
                self.repository.finish_job(self.config.id, job_id, {"status": "uncertain"})
                results[recipient_hash] = "uncertain"
                continue
            receipt = {
                "report_id": report_id,
                "recipient_hash": recipient_hash,
                "status": "submitting",
                "started_at": now.isoformat(),
                "provider_id": None,
            }
            self.repository.put(self.config.id, "report_receipt", identity, receipt)
            envelope = Envelope(
                tenant_id=self.config.id,
                recipient=recipient,
                sender=self.config.sender,
                reply_to=self.config.reply_to,
                subject=subject,
                text=markdown,
                html='<!doctype html><html lang="en"><head><meta charset="utf-8">'
                f"<title>{html.escape(subject)}</title></head><body>"
                '<main style="max-width:760px;margin:auto;padding:24px;font:16px Arial,sans-serif;">'
                "<p>Operational email performance report for your configured service contact.</p>"
                '<pre style="white-space:pre-wrap;font:14px Arial,sans-serif;">'
                + html.escape(markdown)
                + "</pre></main></body></html>",
            )
            try:
                provider_id = self.provider.send(envelope, f"report-{identity}")
                receipt.update(status="dry_run" if dry_run else "accepted", provider_id=provider_id)
            except DeliveryRejected:
                receipt.update(
                    status="rejected", detail="Provider explicitly rejected the service report"
                )
            except DeliveryUncertain:
                receipt.update(
                    status="uncertain", detail="Provider outcome unknown; reconcile manually"
                )
            except Exception:  # noqa: BLE001 - transport boundary must hold every unknown outcome
                receipt.update(
                    status="uncertain", detail="Unexpected submission failure; reconcile manually"
                )
            receipt["finished_at"] = now.isoformat()
            self.repository.put(self.config.id, "report_receipt", identity, receipt)
            self.repository.finish_job(self.config.id, job_id, {"status": receipt["status"]})
            results[recipient_hash] = receipt["status"]
        return {
            "status": "processed",
            "counts": dict(Counter(results.values())),
            "recipients": results,
        }

    def _recipients(self) -> list[str]:
        recipients: list[str] = []
        for configured in self.config.report_recipients:
            BrandedEmailRenderer._mailbox(configured)
            address = getaddresses([configured])[0][1]
            if address.casefold() not in {item.casefold() for item in recipients}:
                recipients.append(address)
        if len(recipients) > 20:
            raise ValueError("At most 20 configured report recipients are allowed")
        return recipients
