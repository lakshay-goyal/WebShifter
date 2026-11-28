from datetime import datetime, timedelta

from pinterest_agent.domain_models.merchant_catalog_models import calculate_record_digest
from pinterest_agent.domain_models.pinterest_launch_models import (
    PinPublicationApproval,
    PublicationOutcome,
)
from pinterest_agent.feature_services.rate_limit_retry_policy import RateLimitRetryPolicy
from pinterest_agent.ports.pinterest_launch_ports import (
    MerchantCatalogReader,
    PinPublicationRepository,
    PinterestPinPublisher,
)


class SelectedPinLaunchPublicationService:
    def __init__(
        self,
        configuration,
        repository: PinPublicationRepository,
        catalog_reader: MerchantCatalogReader,
        catalog_validator,
        publisher: PinterestPinPublisher,
        content_validator,
        retry_policy: RateLimitRetryPolicy | None = None,
        event_recorder=None,
        creative_root=None,
    ):
        self.configuration = configuration
        self.repository = repository
        self.catalog_reader = catalog_reader
        self.catalog_validator = catalog_validator
        self.publisher = publisher
        self.content_validator = content_validator
        self.retry_policy = retry_policy or RateLimitRetryPolicy(
            getattr(configuration, "rate_limit_max_attempts", 6),
            getattr(configuration, "rate_limit_base_backoff_seconds", 60),
            getattr(configuration, "rate_limit_max_backoff_seconds", 3600),
        )
        self.event_recorder = event_recorder
        self.creative_root = creative_root

    def approve_individually_selected_pin(
        self,
        pin_id: str,
        selected_by: str,
        scheduled_at: datetime,
        expires_at: datetime,
        now: datetime,
    ) -> PinPublicationApproval:
        merchant = self.configuration.merchant
        draft = self.repository.get_pin_draft(merchant.tenant_id, pin_id)
        if not draft.board_id or not draft.board_id.isdigit():
            raise ValueError("Supply a verified numeric board ID before approval")
        if scheduled_at < now - timedelta(minutes=5):
            raise ValueError("Publication schedule is in the past")
        approval = PinPublicationApproval(
            tenant_id=merchant.tenant_id,
            pin_id=pin_id,
            draft_digest=calculate_record_digest(draft),
            merchant_digest=calculate_record_digest(merchant),
            publication_policy_digest=self.configuration.calculate_publication_policy_digest(),
            mode=self.configuration.publication_mode,
            selected_by=selected_by,
            selected_at=now,
            scheduled_at=scheduled_at,
            expires_at=expires_at,
        )
        self.repository.save_selected_pin_approval(approval)
        return approval

    def publish_due_selected_pin(self, pin_id: str, now: datetime) -> PublicationOutcome:
        merchant = self.configuration.merchant
        draft, approval = self.repository.claim_selected_pin(merchant.tenant_id, pin_id, now)
        try:
            if approval.mode != self.configuration.publication_mode:
                raise ValueError("Publication mode changed after approval")
            if approval.draft_digest != calculate_record_digest(draft):
                raise ValueError("Approved Pin content changed")
            if approval.merchant_digest != calculate_record_digest(merchant):
                raise ValueError("Merchant settings changed after approval")
            if (
                approval.publication_policy_digest
                != self.configuration.calculate_publication_policy_digest()
            ):
                raise ValueError("Publication policy changed after approval")
            if approval.selected_at > now:
                raise ValueError("Approval selection is dated in the future")
            if self.configuration.publication_mode == "live":
                if not self.configuration.live_publication_enabled:
                    raise ValueError("Live publication is disabled")
                evidence = {item.task_id: item for item in merchant.setup_evidence}
                for required in ("business_account", "publishing_access", "landing_page_test"):
                    item = evidence.get(required)
                    if not item or item.status != "verified" or item.verified_at > now:
                        raise ValueError(f"Live publication requires verified {required} evidence")
                    if required == "landing_page_test" and now - item.verified_at > timedelta(
                        hours=self.configuration.max_catalog_age_hours
                    ):
                        raise ValueError("Landing-page test evidence is stale")
            snapshot = self.catalog_reader.read_catalog_snapshot(merchant)
            findings = self.catalog_validator.inspect_catalog(merchant, snapshot, now)
            eligible = self.catalog_validator.select_eligible_products(snapshot, findings)
            current = next((item for item in eligible if item.product_id == draft.product_id), None)
            if current is None or calculate_record_digest(current) != draft.product_digest:
                raise ValueError(
                    "Current stock, price, image or product facts invalidate this approval"
                )
            self.content_validator.validate_exact_product_content(merchant, current, draft)
            creative_bytes = None
            if draft.creative_variant != "source":
                if self.creative_root is None:
                    raise ValueError("Rendered creative storage is not configured")
                creative_bytes = self.content_validator.read_verified_creative_bytes(
                    self.creative_root, draft
                )
            outcome = self.publisher.publish_selected_pin(draft, merchant, creative_bytes)
        except ValueError as error:
            outcome = PublicationOutcome(status="rejected", message=str(error))
        except Exception:
            # Once a publisher may have been invoked, a failure cannot authorize a retry.
            outcome = PublicationOutcome(
                status="uncertain",
                message="Publication interrupted; reconcile outcome before retrying.",
            )
        if outcome.status == "rate_limited":
            attempt = self.repository.read_attempt_count(merchant.tenant_id, pin_id) + 1
            next_attempt = self.retry_policy.schedule_next_attempt(
                attempt, outcome.retry_after_seconds, now, approval.expires_at
            )
            outcome = (
                outcome.model_copy(update={"next_attempt_at": next_attempt})
                if next_attempt
                else PublicationOutcome(
                    status="rejected",
                    message="Pinterest rate limit persisted past the retry budget or approval "
                    "window; the media reservation was released for a new approval.",
                )
            )
        self.repository.record_publication_outcome(merchant.tenant_id, pin_id, outcome)
        self._record_event(draft, outcome, now)
        return outcome

    def _record_event(self, draft, outcome, now):
        if self.event_recorder is None:
            return
        event_type = {
            "published": "pin_published",
            "dry_run": "pin_dry_run",
            "rate_limited": "pin_rate_limited",
            "rejected": "pin_rejected",
            "uncertain": "pin_uncertain",
        }.get(outcome.status)
        if event_type:
            self.event_recorder.record_event(
                draft.tenant_id,
                event_type,
                now,
                pin_id=draft.pin_id,
                provider_pin_id=outcome.provider_pin_id,
                product_id=draft.product_id,
                payload={
                    "message": outcome.message[:200],
                    "mode": self.configuration.publication_mode,
                },
            )

    def apply_live_pin_action(self, action_id: str, now: datetime):
        merchant = self.configuration.merchant
        action = self.repository.claim_live_pin_action(merchant.tenant_id, action_id, now)
        try:
            if action["action"] == "withdraw":
                outcome = self.publisher.withdraw_published_pin(action["provider_pin_id"], merchant)
            elif action["action"] == "update":
                outcome = self.publisher.update_published_pin(
                    action["provider_pin_id"], action["payload"], merchant
                )
            else:
                raise ValueError("Unknown live Pin action")
        except ValueError as error:
            from pinterest_agent.domain_models.pinterest_launch_models import LivePinActionOutcome

            outcome = LivePinActionOutcome(status="rejected", message=str(error))
        self.repository.record_live_pin_action_outcome(merchant.tenant_id, action_id, outcome)
        if self.event_recorder is not None and outcome.status in ("applied", "dry_run"):
            self.event_recorder.record_event(
                merchant.tenant_id,
                "live_pin_withdrawn" if action["action"] == "withdraw" else "live_pin_updated",
                now,
                pin_id=action["pin_id"],
                provider_pin_id=action["provider_pin_id"],
                payload={"reason": action["reason"], "status": outcome.status},
            )
        return outcome
