"""Final deterministic proof that a Pin still describes its verified product."""

from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from pinterest_agent.domain_models.merchant_catalog_models import calculate_record_digest
from pinterest_agent.feature_services.grounded_pin_draft_creation_service import (
    GroundedPinDraftCreationService,
)


class PinContentQualityValidationService:
    @staticmethod
    def canonicalize_product_destination(value: str) -> str:
        parsed = urlsplit(value)
        return urlunsplit(
            parsed._replace(
                query=urlencode(
                    sorted(
                        (key, value)
                        for key, value in parse_qsl(parsed.query)
                        if not key.lower().startswith("utm_")
                    )
                ),
                fragment="",
            )
        )

    def validate_exact_product_content(self, merchant, product, draft) -> None:
        if draft.tenant_id != merchant.tenant_id or draft.product_id != product.product_id:
            raise ValueError("Pin identity does not match this merchant product")
        if draft.product_digest != calculate_record_digest(product):
            raise ValueError("Pin product evidence has changed")
        if draft.title != product.title or draft.image_url != product.image_url:
            raise ValueError("Pin title or image does not match current product evidence")
        if self.canonicalize_product_destination(draft.destination_url) != (
            self.canonicalize_product_destination(product.product_url)
        ):
            raise ValueError("Pin destination does not match current product evidence")
        if draft.board_id != merchant.board_ids_by_category.get(product.category):
            raise ValueError("Pin board does not match approved merchant configuration")
        if not set(draft.selected_fact_keys).issubset(product.verified_facts):
            raise ValueError("Pin refers to unknown product fact keys")
        facts = " ".join(product.verified_facts[key] for key in draft.selected_fact_keys)
        intro = GroundedPinDraftCreationService.FORMAT_INTRODUCTION[draft.creative_format]
        expected_description = (
            f"{intro}: {product.title}. {facts} Theme: {draft.selected_keyword}. "
            f"View current product details at {merchant.brand_name}."
        ).strip()
        if draft.description != expected_description:
            raise ValueError("Pin description includes unverified or modified text")
        if draft.alt_text != f"Merchant-provided photograph of {product.title}.":
            raise ValueError("Pin alt text includes unverified or modified text")
        if draft.image_width != product.image_width or draft.image_height != product.image_height:
            raise ValueError("Pin image dimensions differ from merchant evidence")
