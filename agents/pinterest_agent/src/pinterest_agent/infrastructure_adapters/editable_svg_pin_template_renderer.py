"""Portable merchant-editable vector templates, not synthetic product photography."""

from html import escape
from textwrap import wrap

from pinterest_agent.domain_models.merchant_catalog_models import MerchantProfile
from pinterest_agent.domain_models.pinterest_launch_models import PinDraft


class EditableSvgPinTemplateRenderer:
    def render_editable_template(self, merchant: MerchantProfile, draft: PinDraft) -> str:
        title_lines = wrap(draft.title, width=30)[:3]
        title_elements = "".join(
            f'<text x="70" y="{1155 + index * 65}" font-size="46" '
            f'font-family="sans-serif" fill="{merchant.brand_color}">{escape(line)}</text>'
            for index, line in enumerate(title_lines)
        )
        return (
            '<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1500" '
            'viewBox="0 0 1000 1500" role="img">'
            f"<title>{escape(draft.title)}</title>"
            '<rect width="1000" height="1500" fill="#FAF8F3"/>'
            f'<rect width="1000" height="120" fill="{merchant.brand_color}"/>'
            '<text x="70" y="78" fill="#FFFFFF" font-size="38" font-family="sans-serif">'
            f"{escape(merchant.brand_name)}</text>"
            f'<image href="{escape(draft.image_url, quote=True)}" x="50" y="170" '
            'width="900" height="900" preserveAspectRatio="xMidYMid meet"/>'
            f"{title_elements}"
            '<text x="70" y="1430" font-size="28" font-family="sans-serif" fill="#333333">'
            "Explore product details</text>"
            "</svg>"
        )
