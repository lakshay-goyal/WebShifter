from datetime import datetime, timedelta

from pinterest_agent.domain_models.merchant_catalog_models import calculate_record_digest
from pinterest_agent.domain_models.pinterest_launch_models import (
    PinPublicationApproval,
    PublicationOutcome,
)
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
    ):
        self.configuration = configuration
        self.repository = repository
        self.catalog_reader = catalog_reader
        self.catalog_validator = catalog_validator
        self.publisher = publisher
        self.content_validator = content_validator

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
            outcome = self.publisher.publish_selected_pin(draft, merchant)
        except ValueError as error:
            outcome = PublicationOutcome(status="rejected", message=str(error))
        except Exception:
            # Once a publisher may have been invoked, a failure cannot authorize a retry.
            outcome = PublicationOutcome(
                status="uncertain",
                message="Publication interrupted; reconcile outcome before retrying.",
            )
        self.repository.record_publication_outcome(merchant.tenant_id, pin_id, outcome)
        return outcome
