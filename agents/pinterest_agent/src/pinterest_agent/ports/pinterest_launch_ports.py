"""Small replaceable boundaries; business services do not construct I/O clients."""

from datetime import datetime
from typing import Protocol

from pinterest_agent.domain_models.merchant_catalog_models import (
    CatalogSnapshot,
    KeywordOpportunity,
    MerchantProfile,
    ProductRecord,
)
from pinterest_agent.domain_models.pinterest_launch_models import (
    LaunchDeliverables,
    PinDraft,
    PinPublicationApproval,
    ProductCreativeSelection,
    PublicationOutcome,
)


class MerchantCatalogReader(Protocol):
    def read_catalog_snapshot(self, merchant: MerchantProfile) -> CatalogSnapshot: ...


class KeywordEvidenceReader(Protocol):
    def read_keyword_opportunities(self) -> list[KeywordOpportunity]: ...


class ProductCreativeSelector(Protocol):
    def select_product_creative(
        self, product: ProductRecord, opportunities: list[KeywordOpportunity]
    ) -> ProductCreativeSelection: ...


class EditablePinTemplateRenderer(Protocol):
    def render_editable_template(self, merchant: MerchantProfile, draft: PinDraft) -> str: ...


class PortableHandoffWriter(Protocol):
    def write_handoff_bundle(
        self, merchant: MerchantProfile, result: LaunchDeliverables
    ) -> str: ...


class PinterestPinPublisher(Protocol):
    def publish_selected_pin(
        self, draft: PinDraft, merchant: MerchantProfile
    ) -> PublicationOutcome: ...


class LaunchFeature(Protocol):
    def prepare_deliverable(
        self, merchant: MerchantProfile, catalog: CatalogSnapshot, now: datetime
    ) -> dict: ...


class PinPublicationRepository(Protocol):
    def save_pin_drafts(self, drafts: list[PinDraft]) -> None: ...
    def get_pin_draft(self, tenant_id: str, pin_id: str) -> PinDraft: ...
    def save_selected_pin_approval(self, approval: PinPublicationApproval) -> None: ...
    def claim_selected_pin(
        self, tenant_id: str, pin_id: str, now: datetime
    ) -> tuple[PinDraft, PinPublicationApproval]: ...
    def record_publication_outcome(
        self, tenant_id: str, pin_id: str, outcome: PublicationOutcome
    ) -> None: ...
