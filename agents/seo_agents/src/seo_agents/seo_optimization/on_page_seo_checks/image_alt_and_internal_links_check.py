"""Check 3 'image_alt' (model, small; was 'media_links'): image alt text, generic-anchor rewrites and up to three
contextual internal links.

The internal-link step offers the model the LINK_CANDIDATES_SENT most relevant unlinked, indexable site URLs
(rank_link_candidates: keyword / title overlap, a useful page-type pair, weakly linked targets first, the target's keyword
already on this page) and accepts only URLs from that sent list. The site-wide link plan is spec D's planner.
"""

from __future__ import annotations

import re

from seo_agents.seo_optimization.change_proposals import change_operations
from seo_agents.seo_optimization.change_proposals.site_wide_change_builder import NOT_INDEXABLE_PATH, indexable_site_urls
from seo_agents.seo_optimization.change_proposals import expected_page_preview_renderer
from seo_agents.seo_optimization.content_validation import answer_shape_checks
from seo_agents.seo_optimization.content_validation import keyword_density
from seo_agents.seo_optimization.content_validation import link_and_anchor_checks
from seo_agents.seo_optimization.content_validation import number_grounding
from seo_agents.seo_optimization.content_validation import text_tokenization
from seo_agents.seo_optimization.content_validation.content_policy import PAGE_CONTENT_LIMITS
from seo_agents.seo_optimization.seo_check_framework.base_seo_check import BaseSeoCheck, check_result
from seo_agents.seo_optimization.seo_check_framework.page_context import PageContext, image_alt_quality_status

# ====================================================================== image alts + anchors + new links (small)
LINKS_SCHEMA = {'type': 'object', 'required': ['alts', 'anchors', 'new_links']}
LINK_CANDIDATES_SENT = 20
URL_PAGE_TYPES = (('product', re.compile(r'/products?/[^/]+')), ('collection', re.compile(r'/collections?/[^/]+|/shop/?$|/products/?$')),
                  ('article', re.compile(r'/(?:blog|posts?|articles?|news)/[^/]+')))
USEFUL_PAGE_TYPE_PAIRS = {('product', 'collection'), ('collection', 'product'), ('article', 'product'), ('article', 'collection')}


def images_needing_alt(ctx):
    """Visible images (one per src) whose alt is missing, generic, composed, or empty above the fold: (id, image, status)."""
    images, seen = [], set()
    for image in ctx['images']:
        if not image.get('src') or image.get('visible') is False or image['src'] in seen:
            continue
        seen.add(image['src'])
        status = image_alt_quality_status(image)
        if status in ('missing', 'generic', 'composed') or (status == 'empty' and image.get('above_fold')):
            images.append((f'img{len(images) + 1}', image, status))
    return images


def links_with_generic_anchors(ctx):
    """Rendered internal links whose anchor is generic ('click here') or a single word in the main content."""
    return [l for l in ctx['links'] if l['renders'] and l.get('href') and l.get('kind') in ('internal', None, 'relative')
            and (l['anchor'].lower() in link_and_anchor_checks.GENERIC_ANCHORS or (l.get('in_main') and len(l['anchor'].split()) <= 1
                                                              and l.get('section') not in ('nav', 'header', 'footer')))]


def image_alt_answer_validator(ctx, image_ids, link_ids, candidate_urls, section_ids):
    """The validator for the model answer: ids must be the packet's ids, texts grounded and within the limits."""
    def validate(a):
        answer_shape_checks.require_json_keys(a, 'alts', 'anchors', 'new_links')
        for i, item in enumerate(a['alts']):
            if not isinstance(item, dict) or item.get('id') not in image_ids:
                raise ValueError(f'alts[{i}].id must be one of the image ids')
            if item.get('decorative'):
                item['alt'] = ''
                continue
            item['alt'] = answer_shape_checks.text_length(item.get('alt'), *PAGE_CONTENT_LIMITS['ALT_CHARS'], f'alts[{i}].alt')
            if re.match(r'(?i)(image|picture|photo) of\b', item['alt']):
                raise ValueError(f'alts[{i}].alt must not start with "image of"')
            number_grounding.require_numbers_grounded(item['alt'], ctx['corpus'], f'alts[{i}].alt')
            keyword_density.keeps_client_terms(item['alt'], ctx['corpus'], f'alts[{i}].alt')
        for i, item in enumerate(a['anchors']):
            if not isinstance(item, dict) or item.get('id') not in link_ids:
                raise ValueError(f'anchors[{i}].id must be one of the link ids')
            link_and_anchor_checks.check_anchor(item.get('anchor'), f'anchors[{i}].anchor')
            low, high = PAGE_CONTENT_LIMITS['NAV_ANCHOR_WORDS'] if link_ids[item['id']].get('section') in ('nav', 'header', 'footer') else PAGE_CONTENT_LIMITS['ANCHOR_WORDS']
            if not low <= len(text_tokenization.lowercase_words_without_markup(item['anchor'])) <= high:
                raise ValueError(f'anchors[{i}].anchor must be {low}-{high} words')
            number_grounding.require_numbers_grounded(item['anchor'], ctx['corpus'], f'anchors[{i}]')
        if len(a['new_links']) > PAGE_CONTENT_LIMITS['NEW_LINKS'][1]:
            raise ValueError(f'at most {PAGE_CONTENT_LIMITS["NEW_LINKS"][1]} new links')
        for i, n in enumerate(a['new_links']):
            if not isinstance(n, dict) or n.get('href') not in candidate_urls:
                raise ValueError(f'new_links[{i}].href must be one of site_urls')
            link_and_anchor_checks.check_anchor(n.get('anchor'), f'new_links[{i}].anchor')
            if n.get('section_id') not in section_ids:
                raise ValueError(f'new_links[{i}].section_id must be one of the section ids')
        return a
    return validate


def alt_text_changes(ctx, answer_alts, image_ids):
    """images.alt changes: per-item data alts (plus one template edit per template) or literal alt attributes."""
    changes = []
    templates_done = set()
    for item in answer_alts:
        image, status = image_ids[item['id']]
        edit = image.get('alt_edit') or image.get('edit') or {}
        if (edit.get('kind') == 'json' and edit.get('pointer')) or status == 'composed':
            pointer = (edit.get('pointer') or '').rstrip('/')
            if status == 'composed' or not pointer.endswith('/alt'):
                pointer = pointer + '/alt'
            target = change_operations.target_of({**edit, 'pointer': pointer, 'kind': 'json', 'attr': None}, confidence=0.9)
            if target:
                target['scope'] = 'data'
            changes.append(change_operations.make_change(ctx, 'image_alt', 'images.alt', image.get('alt'), item['alt'], target=target, op='set_json',
                                           confidence=0.8, rationale='Per-item alt stored with the data item', extra={'src': image['src']}))
            template = edit.get('template')
            if isinstance(template, dict) and template.get('file'):
                key = (template['file'], template.get('line'))
                if key not in templates_done:
                    templates_done.add(key)
                    t_target = change_operations.target_of({**template, 'kind': 'literal', 'attr': 'alt'}, confidence=0.85)
                    if t_target:
                        t_target['scope'] = 'template'
                    changes.append(change_operations.make_change(ctx, 'image_alt', 'images.alt_template', 'alt composed from the item title',
                                                   'alt={item.alt} (fallback to the current composed text)', target=t_target,
                                                   op='set_attr', confidence=0.8,
                                                   rationale='One template edit so every rendered item uses its own alt field'))
        else:
            changes.append(change_operations.make_change(ctx, 'image_alt', 'images.alt', image.get('alt'), item['alt'],
                                           target=change_operations.target_of(edit, attr='alt', confidence=0.9 if edit.get('kind') == 'literal' else None),
                                           op='set_attr', confidence=0.8, rationale='Descriptive alt text (what the image shows and why)',
                                           extra={'src': image['src']}))
    return changes


def anchor_text_changes(ctx, answer_anchors, link_ids):
    """links.anchor changes for the rewritten anchors that differ from the current text."""
    changes = []
    for item in answer_anchors:
        link = link_ids[item['id']]
        if text_tokenization.lowercase_ascii_words_without_markup(item['anchor']) == text_tokenization.lowercase_ascii_words_without_markup(link['anchor']):
            continue
        edit = link.get('anchor_edit') or link.get('edit')
        changes.append(change_operations.make_change(ctx, 'image_alt', 'links.anchor', link['anchor'], item['anchor'],
                                       target=change_operations.target_of(edit, confidence=link.get('confidence')), op='set_text', confidence=0.7,
                                       rationale=item.get('reason') or 'Descriptive anchor text', extra={'href': link['href'], 'link_id': link['id']}))
    return changes


def new_internal_link_changes(ctx, answer_new_links, section_ids):
    """links.new changes: an <a> inserted at the end of the chosen section."""
    changes = []
    for n in answer_new_links:
        section = section_ids[n['section_id']]
        edit = next((b['edit'] for b in reversed(section['blocks']) if b.get('edit')), section.get('edit'))
        changes.append(change_operations.make_change(ctx, 'image_alt', 'links.new', None, {'href': n['href'], 'anchor': n['anchor']},
                                       target=change_operations.target_of(edit, placement=f'inside "{section["heading"]}"'), op='insert_node', confidence=0.6,
                                       html=f'<a href="{n["href"]}">{expected_page_preview_renderer.escaped_html_keeping_inline_tags(n["anchor"])}</a>',
                                       rationale=n.get('reason') or 'Contextual internal link to a related page', requirement='links'))
    return changes


def url_page_type(url):
    """product | collection | article from the URL path, else None."""
    path = str(url or '').lower().split('?')[0]
    return next((page_type for page_type, rule in URL_PAGE_TYPES if rule.search(path)), None)


def candidate_title_words(row):
    """Content words of a candidate's title, else of its URL path."""
    return text_tokenization.content_tokens(row.get('title') or re.sub(r'[/_-]+', ' ', str(row.get('url') or '')))


def jaccard(a, b):
    return len(a & b) / len(a | b) if a and b else 0.0


def link_candidates(ctx):
    """Unlinked site URLs that may be linked: not this page, not already linked, not noindex / redirected / template /
    error pages (indexable_site_urls of the site pages) and not cart / checkout / account / preview paths."""
    already = {l['href'] for l in ctx['links']}
    site_pages = ctx.get('site_pages') if isinstance(ctx.get('site_pages'), dict) else {}
    excluded = set(site_pages) - set(indexable_site_urls(site_pages))
    return [u for u in ctx['site_urls'] if u['url'] != ctx['url'] and u['url'] not in already and u['url'] not in excluded
            and not NOT_INDEXABLE_PATH.search(u['url'])]


def rank_link_candidates(ctx, candidates, limit=LINK_CANDIDATES_SENT):
    """The `limit` most relevant candidates, best first (ties by URL, so the order is stable):
    0.5 * jaccard(page keywords + H1 + title words, candidate title words)
    + 0.2 for a useful page-type pair (product <-> collection, article -> product / collection)
    + 0.2 * (1 - in_count / the highest in_count) (weakly linked pages first; a row without in_count counts 0)
    + 0.1 when the candidate's keyword (its `primary_keyword`, else its title) occurs in a section of this page, or it is
      in this page's researched cluster (pillar / related URLs)."""
    page = PageContext.of(ctx)
    keywords = page.target_keywords()
    plan = page.keyword_research_plan()
    h1 = [h['text'] for h in page.get('headings') or [] if h.get('level') == 1]
    page_words = text_tokenization.content_tokens(' '.join(
        [k for k in [keywords.get('primary'), plan.get('primary')] + keywords.get('secondary', []) + list(plan.get('secondary') or []) if k]
        + h1 + [page.get('title') or '']))
    own_type = page.page_type() if page.page_type() in ('product', 'collection', 'article') else url_page_type(page['url'])
    in_counts = {u['url']: in_count_of(u) for u in candidates}
    most = max(in_counts.values(), default=0)
    section_text = ' '.join(b.get('text') or '' for s in page.get('sections') or [] for b in s.get('blocks') or []).lower()
    cluster = plan.get('cluster') or (page.intent().get('cluster') or {})
    clustered = {cluster.get('pillar_url')} | set(cluster.get('related_urls') or [])

    def score(row):
        keyword = str(row.get('primary_keyword') or row.get('title') or '').strip().lower()
        return (0.5 * jaccard(page_words, candidate_title_words(row))
                + (0.2 if (own_type, url_page_type(row['url'])) in USEFUL_PAGE_TYPE_PAIRS else 0.0)
                + 0.2 * (1 - (in_counts[row['url']] / most if most else 0))
                + (0.1 if (keyword and keyword in section_text) or row['url'] in clustered else 0.0))
    return sorted(candidates, key=lambda row: (-round(score(row), 6), row['url']))[:limit]


def in_count_of(row):
    """Inbound internal links of a site URL row (`in_count` or `links.in_count`), 0 when exploration gave none."""
    value = row.get('in_count', (row.get('links') or {}).get('in_count') if isinstance(row.get('links'), dict) else None)
    return value if isinstance(value, (int, float)) and value > 0 else 0


def check_image_alt(ctx, prior, writer):
    """Selects weak alts / generic anchors / unlinked site URLs, asks the model, and turns its answer into changes."""
    ctx = PageContext.of(ctx, prior)
    intent = ctx.intent()
    images = images_needing_alt(ctx)
    links = links_with_generic_anchors(ctx)
    candidates = rank_link_candidates(ctx, link_candidates(ctx))
    if not images and not links and not candidates:
        return check_result(status='skipped', data={'reason': 'no weak alts, no generic anchors and no unlinked site URLs'})
    plan = ctx.page_plan()
    section_ids = {f's{i + 1}': s for i, s in enumerate(ctx['sections']) if not s['data_driven']}
    packet = {'images': [{'id': iid, 'src': i['src'], 'alt': i.get('alt'), 'alt_status': st, 'data_driven': st == 'composed' or
                          (i.get('alt_edit') or {}).get('kind') == 'json'} for iid, i, st in images],
              'links': [{'id': l['id'], 'href': l['href'], 'anchor': l['anchor'], 'section': l.get('section')} for l in links],
              'site_urls': [{'url': u['url'], 'title': u['title']} for u in candidates],
              'sections': [{'id': sid, 'heading': s['heading']} for sid, s in section_ids.items()],
              'intent': {k: intent.get(k) for k in ('primary_query', 'entities')}, 'brand': ctx.brand_name(),
              'h1': plan.get('h1'), 'stack': {'framework': ctx['framework'], 'head_scope': ctx['head_scope']}}
    image_ids = {iid: (i, st) for iid, i, st in images}
    link_ids = {l['id']: l for l in links}
    candidate_urls = {u['url'] for u in candidates}  # only the URLs the model was shown
    validate = image_alt_answer_validator(ctx, image_ids, link_ids, candidate_urls, section_ids)
    answer, meta = writer.write('media-links', packet, validate, LINKS_SCHEMA)
    changes = (alt_text_changes(ctx, answer['alts'], image_ids)
               + anchor_text_changes(ctx, answer['anchors'], link_ids)
               + new_internal_link_changes(ctx, answer['new_links'], section_ids))
    return check_result(data=answer, changes=changes, meta=meta)


class ImageAltCheck(BaseSeoCheck):
    """Check: Alt text for weak/missing alts, better generic anchors, up to three internal links (model, small)."""

    name = 'image_alt'
    skill = 'media-links'
    seo_category = 'on_page'
    uses_model = True
    depends_on = ('intent',)

    def run(self, ctx, prior, writer):
        return check_image_alt(ctx, prior, writer)
