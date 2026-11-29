"""On-page checks (seo_category 'on_page'): the content and HTML a writer edits on the page.

Files, in run order:
    search_intent_check.py                 1  'intent'            primary query, intent, journey stage (model)
    page_plan_check.py                     2  'page_plan'         title, meta, H1, outline, sections, FAQ (model); first measures
                                                                  keyword placement (keyword_placement.py -> data['placement'])
    image_alt_and_internal_links_check.py  3  'image_alt'         alt text, generic anchors, ranked internal links (model)
    head_hygiene_check.py                  7  'head_hygiene'      the current title / meta description hygiene (pixel widths:
                                                                  CHARACTER_WIDTH_RULES_IN_PRIORITY_ORDER) + Open Graph / X card
    heading_structure_check.py             8  'heading_structure' H1 count/visibility, heading hierarchy
    content_quality_check.py               9  'content_quality'   thin / near-duplicate / readability / placeholder copy

Shared helpers (not checks):
    keyword_placement.py                   measure(ctx): where target keywords appear today, stuffing, alignment gaps
"""
