"""Internal link graph: inbound sources per page (template-aware), in-degree, and orphan-page candidates."""

from __future__ import annotations

from urllib.parse import urljoin

from seo_agents.codebase_exploration.site_model.url_manifest import normalize_path, pattern_regex, specificity

MAX_INBOUND_SOURCES = 50


def dynamic_page_patterns(pages):
    """(regex, template url) for the dynamic pages, most specific first: the `patterns` argument below."""
    dynamic = [p for p in pages if p.get('is_dynamic') and p.get('instance_status') == 'template']
    dynamic.sort(key=lambda p: specificity(p.get('route') or p['url']))
    return [(pattern_regex(p.get('route') or p['url']), p['url']) for p in dynamic]


def annotate_inbound_links_and_orphans(pages, patterns=()):
    """Resolve every internal link to its target page (exact URL first, else the most specific dynamic pattern) and
    write `links.in` (sources, capped), `in_count` (true total), `template_in_count` (in-links of the template plus
    those of its instances) and `orphan_candidate` (True / False / None when unresolved shared-layout links make
    it unknown). Returns {target url: inbound count}."""
    by_url = {p['url']: p for p in pages}
    template_of = {p['url']: p['route'] for p in pages if p.get('route') and p.get('route') != p['url'] and p['route'] in by_url}
    inbound, unknown = {}, False
    for page in pages:
        unresolved = 0
        for link in page['links']['out']:
            href = link.get('href') or link.get('served_href')
            if link.get('kind') == 'unresolved' or (link.get('kind') == 'internal' and not href):
                unresolved += 1
                unknown |= bool((link.get('edit') or {}).get('shared'))
                continue
            if link.get('kind') != 'internal':
                continue
            path = normalize_path(urljoin(page['url'], href))
            if not path:
                continue
            target = path if path in by_url else next((url for rx, url in patterns if rx.match(path)), None)
            if target and target != page['url']:
                via = 'served' if not link.get('href') else ('exact' if target == path else 'pattern')
                inbound.setdefault(target, {}).setdefault((page['url'], link.get('el')), {
                    'from': page['url'], 'to': path, 'anchor': link.get('anchor'), 'section': link.get('section'),
                    'el': link.get('el'), 'via': via})
        if unresolved:
            page['links']['unresolved_out'] = unresolved
    rollup = {}
    for url, rows in inbound.items():
        if url in template_of:
            rollup[template_of[url]] = rollup.get(template_of[url], 0) + len(rows)
    for page in pages:
        rows = list(inbound.get(page['url'], {}).values())
        links = page['links']
        links['in'], links['in_count'] = rows[:MAX_INBOUND_SOURCES], len(rows)
        if page.get('instance_status') == 'template':
            links['template_in_count'] = len(rows) + rollup.get(page['url'], 0)
            links['orphan_candidate'] = False if links['template_in_count'] else None
        else:
            links['orphan_candidate'] = None if unknown and not rows else (page['url'] != '/' and not rows)
    return {url: len(rows) for url, rows in inbound.items()}
