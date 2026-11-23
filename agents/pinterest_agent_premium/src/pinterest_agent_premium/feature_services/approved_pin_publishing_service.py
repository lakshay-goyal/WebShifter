"""Deterministic outbox execution refreshes evidence immediately before submission."""

from datetime import datetime
from hashlib import sha256

from ..domain_models.pin_publication_models import (
    RateLimitedPublicationError,
    UncertainPublicationError,
)


class ApprovedPinPublishingService:
    def __init__(
        self,
        configuration,
        snapshot_source,
        draft_repository,
        job_repository,
        catalog_validator,
        publisher,
        content_validator,
    ):
        self._configuration = configuration
        self._source = snapshot_source
        self._drafts = draft_repository
        self._jobs = job_repository
        self._validator = catalog_validator
        self._publisher = publisher
        self._content_validator = content_validator

    def publish_due_selected_pins(self, now: datetime, limit: int = 20) -> list[dict]:
        if not 1 <= limit <= 100:
            raise ValueError("Worker limit must be 1 through 100")
        results = []
        for _ in range(limit):
            job = self._jobs.claim_next_due_job(self._configuration.tenant_id, now)
            if job is None:
                break
            try:
                self._validate_current_approval_and_product(job, now)
            except (ValueError, OSError) as error:
                status, detail, receipt = "blocked", str(error), None
            else:
                try:
                    receipt = self._publisher.publish_selected_pin(job.approval)
                    status, detail = receipt.status, "Selected approved pin processed"
                except RateLimitedPublicationError:
                    status, detail, receipt = (
                        "rate_limited",
                        "Explicit Pinterest rate limit; no automatic retry",
                        None,
                    )
                except UncertainPublicationError:
                    status, detail, receipt = (
                        "uncertain",
                        "Possible acceptance; operator reconciliation required",
                        None,
                    )
                except ValueError as error:
                    status, detail, receipt = "blocked", str(error), None
                except Exception:
                    status, detail, receipt = (
                        "uncertain",
                        "Unexpected transport failure; possible acceptance",
                        None,
                    )
            self._jobs.finish_publishing_job(
                job.tenant_id,
                job.job_id,
                status,
                detail,
                receipt.provider_pin_id if receipt else None,
            )
            results.append({"job_id": job.job_id, "status": status})
        return results

    def _validate_current_approval_and_product(self, job, now):
        approval = job.approval
        if (
            approval.tenant_id != self._configuration.tenant_id
            or approval.draft.tenant_id != approval.tenant_id
        ):
            raise ValueError("Approval tenant mismatch")
        if approval.calculate_approval_fingerprint() != job.approval_fingerprint:
            raise ValueError("Approval content has changed")
        if (
            approval.configuration_fingerprint
            != self._configuration.calculate_publication_configuration_fingerprint()
        ):
            raise ValueError("Configuration changed; approval invalidated")
        if approval.account_id != self._configuration.pinterest_account_id:
            raise ValueError("Pinterest account changed")
        expected_mode = "live" if self._configuration.live_publication_enabled else "dry_run"
        if (
            approval.mode != expected_mode
            or approval.expires_at <= now
            or approval.publish_at > now
        ):
            raise ValueError("Approval mode/schedule/expiry is invalid")
        draft = self._drafts.load_pin_draft(job.tenant_id, approval.draft.draft_id)
        if draft != approval.draft:
            raise ValueError("Stored draft differs from approval")
        snapshot = self._source.collect_merchant_snapshot(job.tenant_id)
        if snapshot.tenant_id != job.tenant_id:
            raise ValueError("Current source returned another tenant")
        if (
            not 0
            <= (now - snapshot.collected_at).total_seconds() / 3600
            <= self._configuration.maximum_snapshot_age_hours
        ):
            raise ValueError("Current catalog evidence is stale or future dated")
        products = {item.product_id: item for item in snapshot.products}
        product = products.get(draft.product_id)
        if product is None or self._validator.inspect_product_quality(product, now):
            raise ValueError("Product is missing, unavailable or fails current quality checks")
        self._content_validator.validate_pin_against_verified_product(draft, product)
        if sha256(product.model_dump_json().encode()).hexdigest() != draft.product_fingerprint:
            raise ValueError("Product facts changed; create and approve a new draft")
