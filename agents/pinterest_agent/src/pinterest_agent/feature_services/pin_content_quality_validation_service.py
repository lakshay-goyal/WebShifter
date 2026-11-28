"""Final deterministic proof that a Pin still describes its verified product."""

from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from pinterest_agent.domain_models.merchant_catalog_models import calculate_record_digest
from pinterest_agent.feature_services.pin_copy_template_catalog import PinCopyTemplateCatalog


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
        expected_description = PinCopyTemplateCatalog.render_description(
            draft.copy_locale,
            draft.creative_format,
            product.title,
            facts,
            draft.selected_keyword,
            merchant.brand_name,
        )
        if draft.description != expected_description:
            raise ValueError("Pin description includes unverified or modified text")
        if draft.alt_text != PinCopyTemplateCatalog.render_alt_text(
            draft.copy_locale, product.title, draft.creative_variant
        ):
            raise ValueError("Pin alt text includes unverified or modified text")
        if draft.creative_variant == "source" and (
            draft.image_width != product.image_width or draft.image_height != product.image_height
        ):
            raise ValueError("Pin image dimensions differ from merchant evidence")

    @staticmethod
    def read_verified_creative_bytes(creative_root, draft) -> bytes | None:
        """Return rendered creative bytes only when they still match the approved digest."""
        import hashlib

        if draft.creative_variant == "source":
            return None
        target = (creative_root / draft.creative_path).resolve()
        if target.parent != (creative_root / "creatives").resolve() or not target.is_file():
            raise ValueError("Approved creative file is unavailable")
        content = target.read_bytes()
        if hashlib.sha256(content).hexdigest() != draft.creative_sha256:
            raise ValueError("Approved creative file changed after approval")
        return content
