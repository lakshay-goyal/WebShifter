"""Read-only sender authentication evidence from a client's Resend domain."""

from __future__ import annotations

import re
from datetime import UTC, datetime
from typing import Any, Literal
from uuid import UUID

import httpx
from pydantic import AwareDatetime, Field

from ..domain import Finding, Record
from .http import ReadOnlyHttpClient, SourceError, SourceOptions

AuthenticationStatus = Literal["verified", "pending", "failed", "unknown"]


class SenderDomainAudit(Record):
    """Provider-observed DNS verification is not an independent mail alignment test."""

    tenant_id: str
    checked_at: AwareDatetime
    provider: str = "resend"
    domain_id: str
    domain: str
    provider_status: str
    spf: AuthenticationStatus
    dkim: AuthenticationStatus
    dmarc: AuthenticationStatus = "unknown"
    sending_capability: Literal["enabled", "disabled", "unknown"] = "unknown"
    open_tracking: bool | None = None
    click_tracking: bool | None = None
    findings: list[Finding] = Field(default_factory=list)
    limitations: list[str] = Field(default_factory=list)


class SenderDomainAuditor:
    """GET an existing domain; never create, verify, update or delete domains.

    `expected_domain` optionally binds the returned domain to the configured sender
    domain. The key needs read access to domain metadata; a sending-only API key
    may not have this capability. Credentials are resolved only when `audit` runs.
    """

    _PROVIDER_STATUSES = frozenset(
        {
            "not_started",
            "pending",
            "verified",
            "partially_verified",
            "partially_failed",
            "failed",
            "temporary_failure",
        }
    )

    def __init__(
        self,
        domain_id: str,
        key_env: str = "RESEND_API_KEY",
        client: httpx.Client | None = None,
        expected_domain: str | None = None,
    ) -> None:
        try:
            self.domain_id = str(UUID(domain_id))
        except (ValueError, AttributeError):
            raise SourceError("Resend domain ID must be a UUID") from None
        self.key_env = key_env
        self.expected_domain = self._domain(expected_domain) if expected_domain else None
        self.http = ReadOnlyHttpClient(client)

    def audit(self, tenant_id: str) -> SenderDomainAudit:
        payload = self.http.json(
            self.http.request(
                "GET",
                f"https://api.resend.com/domains/{self.domain_id}",
                headers={"Authorization": f"Bearer {SourceOptions.secret(self.key_env)}"},
            )
        )
        if not isinstance(payload, dict):
            raise SourceError("Resend domain response must be an object")
        if payload.get("id") != self.domain_id:
            raise SourceError("Resend returned a different domain ID; audit rejected")
        domain = self._domain(payload.get("name"))
        if self.expected_domain and domain != self.expected_domain:
            raise SourceError("Resend domain does not match the expected sender domain")
        records = payload.get("records")
        if not isinstance(records, list) or not all(isinstance(r, dict) for r in records):
            raise SourceError("Resend domain response lacks a valid records list")
        provider_status = payload.get("status")
        if not isinstance(provider_status, str) or provider_status not in self._PROVIDER_STATUSES:
            provider_status = "unknown"
        spf = self._record_status(records, "SPF")
        dkim = self._record_status(records, "DKIM")
        capabilities = payload.get("capabilities")
        sending = capabilities.get("sending") if isinstance(capabilities, dict) else "unknown"
        if not isinstance(sending, str) or sending not in {"enabled", "disabled"}:
            sending = "unknown"
        findings: list[Finding] = []
        for label, status in (("SPF", spf), ("DKIM", dkim)):
            if status != "verified":
                findings.append(
                    Finding(
                        code=f"sender.{label.lower()}.{status}",
                        severity="critical" if status == "failed" else "warning",
                        detail=f"Resend's {label} records are {status}; review the client's domain configuration.",
                        evidence=["Resend GET /domains/{domain_id}: records[].status"],
                    )
                )
        if provider_status != "verified":
            findings.append(
                Finding(
                    code="sender.domain_status",
                    severity="critical"
                    if provider_status in {"failed", "temporary_failure"}
                    else "warning",
                    detail=f"Resend domain status is {provider_status}.",
                    evidence=["Resend GET /domains/{domain_id}: status"],
                )
            )
        if sending != "enabled":
            findings.append(
                Finding(
                    code="sender.sending_capability",
                    severity="critical" if sending == "disabled" else "warning",
                    detail=f"Provider sending capability is {sending}.",
                    evidence=["Resend GET /domains/{domain_id}: capabilities.sending"],
                )
            )
        findings.append(
            Finding(
                code="sender.dmarc.unknown",
                severity="warning",
                detail="DMARC policy and alignment have not been independently checked.",
                evidence=[
                    "No DNS lookup or received-message authentication headers were inspected."
                ],
            )
        )
        return SenderDomainAudit(
            tenant_id=tenant_id,
            checked_at=datetime.now(UTC),
            domain_id=self.domain_id,
            domain=domain,
            provider_status=provider_status,
            spf=spf,
            dkim=dkim,
            dmarc="unknown",
            sending_capability=sending,
            open_tracking=self._optional_bool(payload.get("open_tracking")),
            click_tracking=self._optional_bool(payload.get("click_tracking")),
            findings=findings,
            limitations=[
                "SPF/DKIM reflect Resend's record verification, not an independent DNS or inbox-placement audit.",
                "DMARC policy, alignment and enforcement remain unknown; no DNS dependency is installed.",
                "Verified DNS and enabled tracking do not establish delivery, a human open, sender reputation or reading duration.",
                "Sending and tracking settings are reported only; no provider or DNS configuration is changed.",
            ],
        )

    @staticmethod
    def _domain(value: Any) -> str:
        if not isinstance(value, str):
            raise SourceError("Resend domain name is invalid")
        normalized = value.lower().rstrip(".")
        labels = normalized.split(".")
        if (
            len(normalized) > 253
            or len(labels) < 2
            or any(
                not re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", label) for label in labels
            )
        ):
            raise SourceError("Resend domain name is invalid")
        return normalized

    @staticmethod
    def _record_status(records: list[dict[str, Any]], label: str) -> AuthenticationStatus:
        states = [r.get("status") for r in records if r.get("record") == label]
        if not states:
            return "unknown"
        if any(isinstance(s, str) and s in {"failed", "temporary_failure"} for s in states):
            return "failed"
        if all(s == "verified" for s in states):
            return "verified"
        if any(
            not isinstance(s, str) or s not in {"verified", "pending", "not_started"}
            for s in states
        ):
            return "unknown"
        return "pending"

    @staticmethod
    def _optional_bool(value: Any) -> bool | None:
        return value if isinstance(value, bool) else None

    def close(self) -> None:
        self.http.close()
