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
from pinterest_agent.feature_services.pin_copy_template_catalog import PinCopyTemplateCatalog
from pinterest_agent.ports.pinterest_launch_ports import ProductCreativeSelector


class GroundedPinDraftCreationService:
    # Kept for backwards compatibility; the template catalog is the source of truth.
    FORMAT_INTRODUCTION = PinCopyTemplateCatalog.TEMPLATES["en"].format_introduction

    def __init__(
        self,
        creative_selector: ProductCreativeSelector,
        creative_renderer=None,
        copy_locale: str = "en",
    ):
        self.creative_selector = creative_selector
        self.creative_renderer = creative_renderer
        self.copy_locale = copy_locale
        PinCopyTemplateCatalog.require_supported_locale(copy_locale)

    def create_product_pin_draft(
        self,
        merchant: MerchantProfile,
        product: ProductRecord,
        opportunities: list[KeywordOpportunity],
    ) -> PinDraft:
        selection = self.select_grounded_creative(product, opportunities)
        return self.assemble_pin_draft(merchant, product, opportunities, selection, "source", None)

    def create_product_pin_drafts(
        self,
        merchant: MerchantProfile,
        product: ProductRecord,
        opportunities: list[KeywordOpportunity],
        creative_variants: list[str],
        allowed_image_hosts: set[str],
    ) -> tuple[list[PinDraft], list[str]]:
        """One grounded selection (at most one model call) shared by up to 3 creatives.

        Returns drafts plus warnings. When no renderer is configured, or rendering fails,
        a single source-photo draft is produced instead of failing the whole preparation.
        """
        selection = self.select_grounded_creative(product, opportunities)
        if self.creative_renderer is None:
            return [
                self.assemble_pin_draft(merchant, product, opportunities, selection, "source", None)
            ], []
        drafts, warnings = [], []
        for variant in creative_variants[:3]:
            try:
                creative = self.creative_renderer.render_product_creative(
                    merchant, product, variant, allowed_image_hosts
                )
            except ValueError as error:
                warnings.append(f"{product.product_id}: {variant} creative unavailable ({error})")
                continue
            drafts.append(
                self.assemble_pin_draft(
                    merchant, product, opportunities, selection, variant, creative
                )
            )
        if not drafts:
            drafts.append(
                self.assemble_pin_draft(merchant, product, opportunities, selection, "source", None)
            )
        return drafts, warnings

    def select_grounded_creative(self, product, opportunities):
        selection = self.creative_selector.select_product_creative(product, opportunities)
        allowed_keywords = {
            item.keyword for item in opportunities if item.category == product.category
        }
        allowed_keywords.add(product.category)
        if selection.product_id != product.product_id or selection.keyword not in allowed_keywords:
            raise ValueError("Creative selection is not grounded in this product's evidence")
        if not set(selection.verified_fact_keys).issubset(product.verified_facts):
            raise ValueError("Creative selection refers to unknown product facts")
        return selection

    def assemble_pin_draft(
        self, merchant, product, opportunities, selection, variant: str, creative
    ) -> PinDraft:
        title = product.title
        facts = " ".join(product.verified_facts[key] for key in selection.verified_fact_keys)
        description = PinCopyTemplateCatalog.render_description(
            self.copy_locale,
            selection.creative_format,
            product.title,
            facts,
            selection.keyword,
            merchant.brand_name,
        )
        if len(description) > 500:
            raise ValueError(
                "Verified copy exceeds the conservative 500-character description limit"
            )
        alt_text = PinCopyTemplateCatalog.render_alt_text(self.copy_locale, product.title, variant)
        identity = {
            "tenant": merchant.tenant_id,
            "product": calculate_record_digest(product),
            "title": title,
            "description": description,
            "alt_text": alt_text,
            "selection": selection.model_dump(),
            "brand": merchant.brand_name,
            "board": merchant.board_ids_by_category.get(product.category),
        }
        # Source-photo English drafts keep their historical identity.
        if variant != "source":
            identity["variant"] = variant
            identity["creative"] = creative.sha256
        if self.copy_locale != "en":
            identity["locale"] = self.copy_locale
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
            alt_text=alt_text,
            image_url=product.image_url,
            destination_url=destination_url,
            board_category=product.category,
            board_id=merchant.board_ids_by_category.get(product.category),
            creative_format=selection.creative_format,
            selected_keyword=selection.keyword,
            selected_fact_keys=selection.verified_fact_keys,
            editable_template_path=f"templates/{pin_id}.svg",
            image_width=creative.width if creative else product.image_width,
            image_height=creative.height if creative else product.image_height,
            provenance=[f"merchant_catalog:{product.product_id}"]
            + [
                item.source_reference for item in opportunities if item.keyword == selection.keyword
            ],
            creative_variant=variant,
            creative_path=creative.relative_path if creative else None,
            creative_sha256=creative.sha256 if creative else None,
            copy_locale=self.copy_locale,
        )

    @staticmethod
    def media_identity(draft: PinDraft) -> str:
        return hashlib.sha256(
            f"{draft.image_url}|{urlsplit(draft.destination_url).path}|"
            f"{draft.creative_sha256 or ''}".encode()
        ).hexdigest()

    def validate_unique_pin_media(self, drafts: list[PinDraft]) -> None:
        identities = [self.media_identity(draft) for draft in drafts]
        if len(identities) != len(set(identities)):
            raise ValueError("Duplicate media and destination combination in launch batch")
