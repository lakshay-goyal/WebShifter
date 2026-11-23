"""Assemble copy from verified facts and a bounded AI-selected editorial strategy."""

import hashlib
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from pinterest_agent.domain_models.merchant_catalog_models import (
    KeywordOpportunity,
    MerchantProfile,
    ProductRecord,
    calculate_record_digest,
)
from pinterest_agent.domain_models.pinterest_launch_models import PinDraft
from pinterest_agent.ports.pinterest_launch_ports import ProductCreativeSelector


class GroundedPinDraftCreationService:
    FORMAT_INTRODUCTION = {
        "product": "Explore this product",
        "lifestyle": "Find inspiration for your space or style",
        "educational": "Explore the product details before planning your next purchase",
        "collection": "Explore this item as part of your collection planning",
        "promotional": "Discover this product spotlight",
    }

    def __init__(self, creative_selector: ProductCreativeSelector):
        self.creative_selector = creative_selector

    def create_product_pin_draft(
        self,
        merchant: MerchantProfile,
        product: ProductRecord,
        opportunities: list[KeywordOpportunity],
    ) -> PinDraft:
        selection = self.creative_selector.select_product_creative(product, opportunities)
        allowed_keywords = {
            item.keyword for item in opportunities if item.category == product.category
        }
        allowed_keywords.add(product.category)
        if selection.product_id != product.product_id or selection.keyword not in allowed_keywords:
            raise ValueError("Creative selection is not grounded in this product's evidence")
        if not set(selection.verified_fact_keys).issubset(product.verified_facts):
            raise ValueError("Creative selection refers to unknown product facts")
        title = product.title
        facts = " ".join(product.verified_facts[key] for key in selection.verified_fact_keys)
        description = (
            f"{self.FORMAT_INTRODUCTION[selection.creative_format]}: {product.title}. "
            f"{facts} Theme: {selection.keyword}. "
            f"View current product details at {merchant.brand_name}."
        ).strip()
        if len(description) > 500:
            raise ValueError(
                "Verified copy exceeds the conservative 500-character description limit"
            )
        identity = {
            "tenant": merchant.tenant_id,
            "product": calculate_record_digest(product),
            "title": title,
            "description": description,
            "alt_text": f"Merchant-provided photograph of {product.title}.",
            "selection": selection.model_dump(),
            "brand": merchant.brand_name,
            "board": merchant.board_ids_by_category.get(product.category),
        }
        pin_id = calculate_record_digest(identity)[:24]
        parsed = urlsplit(product.product_url)
        parameters = [
            (key, value)
            for key, value in parse_qsl(parsed.query, keep_blank_values=True)
            if not key.lower().startswith("utm_")
        ]
        parameters.extend(
            [
                ("utm_source", "pinterest"),
                ("utm_medium", "organic_social"),
                ("utm_campaign", "commerce_launch"),
                ("utm_content", pin_id),
            ]
        )
        destination_url = urlunsplit(parsed._replace(query=urlencode(parameters)))
        if len(destination_url) > 2048:
            raise ValueError("UTM destination exceeds Pinterest's link limit")
        if not product.image_url:
            raise ValueError("Eligible product requires a verified image")
        return PinDraft(
            pin_id=pin_id,
            tenant_id=merchant.tenant_id,
            product_id=product.product_id,
            product_digest=calculate_record_digest(product),
            title=title,
            description=description,
            alt_text=f"Merchant-provided photograph of {product.title}.",
            image_url=product.image_url,
            destination_url=destination_url,
            board_category=product.category,
            board_id=merchant.board_ids_by_category.get(product.category),
            creative_format=selection.creative_format,
            selected_keyword=selection.keyword,
            selected_fact_keys=selection.verified_fact_keys,
            editable_template_path=f"templates/{pin_id}.svg",
            image_width=product.image_width,
            image_height=product.image_height,
            provenance=[f"merchant_catalog:{product.product_id}"]
            + [
                item.source_reference for item in opportunities if item.keyword == selection.keyword
            ],
        )

    def validate_unique_pin_media(self, drafts: list[PinDraft]) -> None:
        identities = [
            hashlib.sha256(
                f"{draft.image_url}|{urlsplit(draft.destination_url).path}".encode()
            ).hexdigest()
            for draft in drafts
        ]
        if len(identities) != len(set(identities)):
            raise ValueError("Duplicate media and destination combination in launch batch")
