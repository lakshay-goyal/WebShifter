"""CrawlDiscoveryStage (graph node 'discover'): queue the next crawl wave from links seen on measured pages.

Pure Python. MAX_WAVES caps the number of crawl waves (the workflow also uses it for the recursion limit).
"""

from __future__ import annotations

import json
import re

from seo_agents.shared.workflow_support.step_logger import log
from seo_agents.utils.config import setting_int, setting_text

MAX_WAVES = 40  # crawl waves; each costs two supersteps (measure_page, discover)
DEFAULT_TEMPLATE_CAPS = {'product': 10, 'collection': 5, 'taxonomy': 5, 'default': 3}
# Utility pages are measured once; links found on them are never expanded.
UTILITY_PAGE = re.compile(r'(?:^|/)(?:cart|checkout|account|my-account|order-confirmation|order-received|login|logout)(?:/|$)', re.I)


def template_caps(raw=None):
    """Per-template crawl caps: SEO_CRAWL_TEMPLATE_CAPS (JSON object) over DEFAULT_TEMPLATE_CAPS."""
    if raw is None:
        raw = setting_text('SEO_CRAWL_TEMPLATE_CAPS')
    caps = dict(DEFAULT_TEMPLATE_CAPS)
    try:
        parsed = json.loads(raw) if raw else {}
    except ValueError:
        parsed = {}
    if isinstance(parsed, dict):
        caps.update({str(k): int(v) for k, v in parsed.items() if isinstance(v, int) and v >= 0})
    return caps


def template_class(route):
    """product | collection | taxonomy | default, from the template route."""
    route = (route or '').lower()
    if re.search(r'product-category|collection|categor', route):
        return 'collection'
    if re.search(r'product-tag|taxonom|/tags?/|/tag\b', route):
        return 'taxonomy'
    if 'product' in route:
        return 'product'
    return 'default'


def template_matchers(pages):
    """(regex, template route) for the manifest's dynamic templates, most specific first."""
    from seo_agents.codebase_exploration.site_model.url_manifest import pattern_regex, specificity
    routes = sorted({p['route'] for p in pages or [] if p.get('is_dynamic') and p.get('instance_status') == 'template' and p.get('route')},
                    key=specificity)
    return [(pattern_regex(route), route) for route in routes]


class CrawlDiscoveryStage:
    """Stage D crawl expansion: links seen on measured pages that are not measured yet (BFS waves)."""

    def __call__(self, state):
        config = state['config']
        measured = state.get('measured', {})
        depth = dict(state.get('depth', {}))
        changed = True
        while changed:  # propagate click depth along observed edges
            changed = False
            for target, origin, _ in state.get('found', []):
                if origin in depth and (target not in depth or depth[origin] + 1 < depth[target]):
                    depth[target] = depth[origin] + 1
                    changed = True
        wave = state.get('wave', 0) + 1
        budget = config['max_pages'] - len(measured)
        max_depth = setting_int('SEO_MAX_CRAWL_DEPTH')
        queued = {path for path, _, _ in state.get('frontier', [])}
        caps, matchers = template_caps(), template_matchers(state.get('pages'))
        counts, capped = dict(state.get('per_template_count') or {}), list(state.get('capped_templates') or [])
        new, seen_new = [], set()
        for target, origin, url in state.get('found', []):
            if target in measured or target in queued or target in seen_new:
                continue
            if depth.get(target) is not None and depth[target] > max_depth:
                continue
            if origin and UTILITY_PAGE.search(origin) and not UTILITY_PAGE.search(target):
                continue
            template = next((route for regex, route in matchers if regex.match(target)), None)
            if template:
                if counts.get(template, 0) >= caps.get(template_class(template), caps['default']):
                    if template not in capped:
                        capped.append(template)
                    continue
                counts[template] = counts.get(template, 0) + 1
            seen_new.add(target)
            new.append((target, depth.get(target), url))
        frontier = new[:max(0, budget)] if wave <= MAX_WAVES else []
        update = {'frontier': frontier, 'depth': depth, 'wave': wave, 'per_template_count': counts, 'capped_templates': capped}
        if frontier:  # the manifest is rebuilt once, in attribute, with every crawled path
            log(f'crawl: {len(frontier)} new internal URLs discovered (measured {len(measured)})')
        return update
