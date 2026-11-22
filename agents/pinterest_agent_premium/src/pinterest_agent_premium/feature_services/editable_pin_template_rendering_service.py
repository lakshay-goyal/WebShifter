"""Editable SVG layout assets use approved photographs; this is not AI image synthesis."""

from html import escape


class EditablePinTemplateRenderingService:
    def render_branded_vertical_template(self, draft, brand_name: str) -> str:
        return f'''<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1500" viewBox="0 0 1000 1500">
<rect width="1000" height="1500" fill="#f7f3ec"/>
<text x="70" y="100" font-size="32" fill="#263c32">{escape(brand_name)}</text>
<image href="{escape(draft.image_url, quote=True)}" x="70" y="170" width="860" height="1000" preserveAspectRatio="xMidYMid meet"/>
<foreignObject x="70" y="1220" width="860" height="200"><div xmlns="http://www.w3.org/1999/xhtml" style="font: 48px sans-serif; color:#263c32; overflow-wrap:anywhere">{escape(draft.title)}</div></foreignObject>
</svg>'''
