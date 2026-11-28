"""Deterministic, template-only Pin copy per locale. Templates never add product claims.

Copy is assembled from the product title, merchant-verified fact strings, an evidenced
keyword and the brand name. Verified fact strings are inserted as supplied (they are
merchant data, not translated). Add a locale by adding one entry to ``TEMPLATES``; the
drafting service and the final content validator both render through this catalog, so a
new locale cannot drift between drafting and publication checks.
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class PinCopyTemplates:
    format_introduction: dict[str, str]
    theme_label: str
    call_to_action: str  # "{brand}" placeholder
    source_alt_text: str  # "{title}" placeholder
    creative_alt_text: str  # "{title}" placeholder
    overlay_call_to_action: str


class PinCopyTemplateCatalog:
    TEMPLATES: dict[str, PinCopyTemplates] = {
        "en": PinCopyTemplates(
            format_introduction={
                "product": "Explore this product",
                "lifestyle": "Find inspiration for your space or style",
                "educational": "Explore the product details before planning your next purchase",
                "collection": "Explore this item as part of your collection planning",
                "promotional": "Discover this product spotlight",
            },
            theme_label="Theme",
            call_to_action="View current product details at {brand}.",
            source_alt_text="Merchant-provided photograph of {title}.",
            creative_alt_text="Merchant-provided photograph of {title} in a 2:3 Pin layout.",
            overlay_call_to_action="Explore product details",
        ),
        "es": PinCopyTemplates(
            format_introduction={
                "product": "Descubre este producto",
                "lifestyle": "Encuentra inspiración para tu espacio o estilo",
                "educational": "Consulta los detalles del producto antes de planificar tu compra",
                "collection": "Descubre este artículo como parte de tu colección",
                "promotional": "Descubre este producto destacado",
            },
            theme_label="Tema",
            call_to_action="Consulta los detalles actuales del producto en {brand}.",
            source_alt_text="Fotografía de {title} proporcionada por el comercio.",
            creative_alt_text="Fotografía de {title} proporcionada por el comercio, formato 2:3.",
            overlay_call_to_action="Ver detalles del producto",
        ),
        "fr": PinCopyTemplates(
            format_introduction={
                "product": "Découvrez ce produit",
                "lifestyle": "Trouvez l'inspiration pour votre intérieur ou votre style",
                "educational": "Consultez les détails du produit avant votre prochain achat",
                "collection": "Découvrez cet article dans le cadre de votre collection",
                "promotional": "Découvrez ce produit à la une",
            },
            theme_label="Thème",
            call_to_action="Voir les détails actuels du produit chez {brand}.",
            source_alt_text="Photographie de {title} fournie par le marchand.",
            creative_alt_text="Photographie de {title} fournie par le marchand, format 2:3.",
            overlay_call_to_action="Voir les détails du produit",
        ),
        "de": PinCopyTemplates(
            format_introduction={
                "product": "Entdecke dieses Produkt",
                "lifestyle": "Finde Inspiration für deinen Raum oder Stil",
                "educational": "Sieh dir die Produktdetails an, bevor du deinen Kauf planst",
                "collection": "Entdecke diesen Artikel als Teil deiner Kollektion",
                "promotional": "Entdecke dieses Produkt im Fokus",
            },
            theme_label="Thema",
            call_to_action="Aktuelle Produktdetails bei {brand} ansehen.",
            source_alt_text="Vom Händler bereitgestelltes Foto von {title}.",
            creative_alt_text="Vom Händler bereitgestelltes Foto von {title} im 2:3-Format.",
            overlay_call_to_action="Produktdetails ansehen",
        ),
    }

    @classmethod
    def require_supported_locale(cls, locale: str) -> PinCopyTemplates:
        language = locale.split("-")[0]
        if language not in cls.TEMPLATES:
            raise ValueError(
                f"No Pin copy templates for locale {locale}; supported: {sorted(cls.TEMPLATES)}"
            )
        return cls.TEMPLATES[language]

    @classmethod
    def render_description(
        cls,
        locale: str,
        creative_format: str,
        title: str,
        facts: str,
        keyword: str,
        brand: str,
    ) -> str:
        templates = cls.require_supported_locale(locale)
        return (
            f"{templates.format_introduction[creative_format]}: {title}. "
            f"{facts} {templates.theme_label}: {keyword}. "
            f"{templates.call_to_action.format(brand=brand)}"
        ).strip()

    @classmethod
    def render_alt_text(cls, locale: str, title: str, creative_variant: str) -> str:
        templates = cls.require_supported_locale(locale)
        template = (
            templates.source_alt_text
            if creative_variant == "source"
            else templates.creative_alt_text
        )
        return template.format(title=title)
