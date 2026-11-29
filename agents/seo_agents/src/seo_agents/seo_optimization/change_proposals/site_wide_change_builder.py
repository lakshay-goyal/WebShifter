"""Site-wide on-page work after every page has run: platform changes (deduplicated across pages), cross-page
duplicates and shared-template changes, robots.txt / sitemap.xml, topic clusters.

`pages` maps page id -> the PageContext of the page (its facts + every check result for it): a page's planned values
come from page.page_plan(), its search intent from page.intent(), its consolidated changes from its QA result.
Cross-page duplicates (page_change_proposals.planned_duplicates) are reported here; marking the duplicating changes
needs_input is page_change_proposals.mark_changes_duplicating_other_pages (the site node calls it)."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
import re

from seo_agents.seo_optimization.change_proposals.page_change_proposals import make_change, planned_duplicates
from seo_agents.seo_optimization.change_proposals.platform_bindings.client_stack import client_stack
from seo_agents.seo_optimization.change_proposals.platform_bindings.hydrogen_site_routes import hydrogen_site_route_changes
from seo_agents.seo_optimization.change_proposals.platform_bindings.wordpress_seo_settings import wordpress_sitemap_setting_change
from seo_agents.shared.exploration_contract.exploration_signals import SITEMAP_ROBOTS_COLLECTOR, gap_codes
from seo_agents.shared.workflow_support.ordered_rule_chain import first_matching_rule


SERVED_STATES = {'present', 'missing', 'spa-shell-fallback', 'redirect', 'error', 'invalid'}


@dataclass(frozen=True)
class ServedStateRule:
    """One rule: matches(http status or None, lowercased content type) -> truthy when the file is in `state`."""

    state: str
    matches: Callable[[int | None, str], object]


SERVED_STATE_RULES_IN_PRIORITY_ORDER = (
    ServedStateRule('spa-shell-fallback', matches=lambda status, ctype: status == 200 and 'html' in ctype),
    ServedStateRule('missing', matches=lambda status, ctype: status in (404, 410)),
    ServedStateRule('redirect', matches=lambda status, ctype: status in (301, 302, 303, 307, 308)),
    ServedStateRule('error', matches=lambda status, ctype: isinstance(status, int) and status != 200),
    ServedStateRule('present', matches=lambda status, ctype: status == 200),
)


def served_state(entry):
    """present | missing | spa-shell-fallback | redirect | error | invalid | None for a served robots.txt / sitemap.xml fact
    (site_served probe {value, http_status, content_type} or the older {status, content_type, kind} shape).
    An explicit state wins; otherwise SERVED_STATE_RULES_IN_PRIORITY_ORDER on the HTTP status (no match -> None)."""
    if isinstance(entry, str):
        return entry if entry in SERVED_STATES else None
    if not isinstance(entry, dict):
        return None
    for key in ('value', 'kind', 'status_kind', 'state'):
        if isinstance(entry.get(key), str) and entry[key] in SERVED_STATES:
            return entry[key]
    status = entry.get('http_status') if isinstance(entry.get('http_status'), int) else entry.get('status')
    if not isinstance(status, int):
        status = entry.get('status_code') if isinstance(entry.get('status_code'), int) else None
    ctype = str(entry.get('content_type') or entry.get('content-type') or '').lower()
    rule = first_matching_rule(SERVED_STATE_RULES_IN_PRIORITY_ORDER, status, ctype)
    return rule.state if rule else None


NOT_INDEXABLE_PATH = re.compile(r'(?:^|/)(?:cart|checkout|account|login|register|preview|search)(?:/|$)|[?&]preview', re.I)


def indexable_site_urls(site_pages):
    """The URLs of `site_pages` ({path: status row}) a crawler should reach: no route templates, no noindex, no
    redirect, no 3xx/4xx/5xx, pages only (kind == 'page'), no cart / checkout / account / login / preview / search
    paths. When exploration measured any page (http_status set), only URLs measured as 200. Sorted."""
    pages = site_pages if isinstance(site_pages, dict) else {}
    measured = any(isinstance(r, dict) and r.get('http_status') is not None for r in pages.values())
    urls = set()
    for url, row in pages.items():
        row = row if isinstance(row, dict) else {}
        status = row.get('http_status')
        if not isinstance(url, str) or not url.startswith('/') or row.get('template') or row.get('noindex') \
                or row.get('redirects_to') or (isinstance(status, int) and status >= 300) or (measured and status != 200) \
                or (row.get('kind') or 'page') != 'page' or any(ch in url for ch in '[]{}*:#') or NOT_INDEXABLE_PATH.search(url):
            continue
        urls.add(url)
    return sorted(urls)


def sitemap_urls(pages, any_ctx):
    """The static sitemap's URLs: indexable_site_urls(site_pages); without site_pages, the selected page contexts
    (`pages`, {page id: context}) that are not noindex and not cart / account / preview paths."""
    site_pages = any_ctx.get('site_pages') if isinstance(any_ctx.get('site_pages'), dict) else {}
    urls = indexable_site_urls(site_pages)
    if not urls:  # fallback: the selected page contexts (the `pages` parameter), never the site_pages dict
        urls = sorted({c['url'] for c in pages.values() if isinstance(c.get('url'), str) and not NOT_INDEXABLE_PATH.search(c['url'])
                       and not ((c.get('site_pages') or {}).get(c['url']) or {}).get('noindex')})
    return urls


def sitemap_elsewhere(robots_entries, pages, any_ctx):
    """A sitemap exists at another location: robots.txt declares `Sitemap:` lines, or exploration discovered pages from a
    live sitemap. Then a 404 on /sitemap.xml is not a missing sitemap."""
    for entry in robots_entries:
        body = entry.get('body') if isinstance(entry, dict) else None
        if isinstance(body, str) and any(line.strip().lower().startswith('sitemap:') for line in body.splitlines()):
            return True
    pages = any_ctx.get('site_pages') if isinstance(any_ctx.get('site_pages'), dict) else {}
    if any(isinstance(r, dict) and r.get('in_sitemap') for r in pages.values()):
        return True
    return any('sitemap:live' in (c.get('discovered_by') or []) for c in pages.values())


def merge_platform_changes(pages):
    """Platform changes merged by id across pages (with the page URLs that raised them), highest impact first, and the
    template/layout/shell/data changes shared by more than one page."""
    # platform changes: one per id across all pages
    platform, shared = {}, {}
    for page_id, page in pages.items():
        data = page.earlier_result_data('qa')
        for change in data.get('site_changes') or []:
            entry = platform.setdefault(change['id'], {**change, 'pages': []})
            entry['pages'].append(page['url'])
        for change in (data.get('changes') or []) + (data.get('changes_more') or []):
            if (change.get('target') or {}).get('scope') in ('template', 'layout', 'shell', 'data'):
                shared.setdefault(change['id'], set()).add(page_id)
    shared_changes = [{'id': cid, 'pages': sorted(pages)} for cid, pages in shared.items() if len(pages) > 1]
    platform_changes = sorted(platform.values(), key=lambda c: (c['impact'] != 'high', c['id']))
    return platform_changes, shared_changes


def topic_clusters(pages):
    """Pages grouped under their pillar URL (from search intent)."""
    clusters = {}
    for page in pages.values():
        intent = page.intent()
        cluster = intent.get('cluster') or {}
        url = page['url']
        key = cluster.get('pillar_url') or url
        clusters.setdefault(key, {'pillar': key, 'pages': []})['pages'].append(
            {'url': url, 'role': cluster.get('role'), 'primary_query': intent.get('primary_query'), 'intent': intent.get('intent')})
    return list(clusters.values())


STATIC_OUTPUT_IN_PUBLIC_STACKS = ('spa', 'next-app', 'next-pages', 'nuxt', 'astro', 'remix', 'sveltekit', 'angular')


def robots_txt_file_change(gaps, robots_state, base, public):
    """Add robots.txt (with the sitemap location) when it is not served; None when the site has one."""
    robots_spa = robots_state == 'spa-shell-fallback'
    if robots_state != 'present' and ('no-robots' in gap_codes(gaps, SITEMAP_ROBOTS_COLLECTOR) or robots_state in ('spa-shell-fallback', 'missing')):
        note = (' Today /robots.txt is answered by the SPA catch-all (200 text/html), so crawlers get no rules; a real file '
                'in the static output is served before the rewrite.') if robots_spa else ''
        return make_change(None, 'site', 'site.robots_txt', 'SPA HTML' if robots_spa else None,
                                       'User-agent: *\nAllow: /\n\nSitemap: ' + (base or '[VERIFY: origin]') + '/sitemap.xml\n',
                                       target={'file': public + 'robots.txt', 'kind': 'add', 'scope': 'platform', 'verified': True,
                                               'key': 'file:robots.txt'},
                                       op='insert_node', impact='medium', confidence=0.9, change_id_='chg_robots_txt',
                                       rationale='robots.txt with the sitemap location.' + note)
    return None


def sitemap_xml_file_change(pages, any_ctx, gaps, served, robots_entry, sitemap_state, base, public):
    """Add sitemap.xml (every indexable route) when it is not served and no sitemap is declared / crawled elsewhere."""
    sitemap_spa = sitemap_state == 'spa-shell-fallback'
    sitemap_needed = sitemap_state != 'present' and ('no-sitemap' in gap_codes(gaps, SITEMAP_ROBOTS_COLLECTOR)
                                                     or sitemap_state in ('spa-shell-fallback', 'missing', 'invalid'))
    if sitemap_needed and sitemap_state not in ('spa-shell-fallback', 'invalid') \
            and sitemap_elsewhere((robots_entry, served.get('robots_txt')), pages, any_ctx):
        sitemap_needed = False  # /sitemap.xml 404s but a sitemap is declared in robots.txt / was crawled elsewhere
    if not sitemap_needed:
        return None
    loc_base = base or '[VERIFY: origin]'
    entries = ''.join(f'  <url><loc>{loc_base}{u}</loc></url>\n' for u in sitemap_urls(pages, any_ctx))
    note = (' Today /sitemap.xml returns the SPA HTML shell.' if sitemap_spa else
            ' Today /sitemap.xml is not a valid urlset.' if sitemap_state == 'invalid' else '')
    return make_change(None, 'site', 'site.sitemap_xml', 'SPA HTML' if sitemap_spa else None,
                                   '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                                   + entries + '</urlset>\n',
                                   target={'file': public + 'sitemap.xml', 'kind': 'add', 'scope': 'platform', 'verified': True,
                                           'key': 'file:sitemap.xml'},
                                   op='insert_node', impact='medium', confidence=0.85, change_id_='chg_sitemap_xml',
                                   rationale='XML sitemap of every indexable route found by exploration (no lastmod: there is no '
                                             'reliable modification date in the JSON).' + note)


def site_file_changes(pages, origin):
    """robots.txt and sitemap.xml add-file changes, each only when the site needs it."""
    any_ctx = next(iter(pages.values()), {}) if pages else {}
    gaps = any_ctx.get('site_gaps') or {}
    served = any_ctx.get('site_served') or {}
    site_facts = any_ctx.get('site') or {}
    # the canonical origin resolved in the context; a local/preview origin is never written into robots/sitemap files
    base = '' if any_ctx.get('origin_is_local') else (any_ctx.get('origin') or origin or '')
    public = 'public/' if any_ctx.get('recipe', {}).get('stack') in STATIC_OUTPUT_IN_PUBLIC_STACKS else ''
    robots_entry = site_facts.get('robots') or served.get('robots_txt')
    sitemap_entry = site_facts.get('sitemap') or served.get('sitemap_xml')
    robots_state, sitemap_state = served_state(robots_entry), served_state(sitemap_entry)
    changes = []
    robots_change = robots_txt_file_change(gaps, robots_state, base, public)
    if robots_change is not None:
        changes.append(robots_change)
    sitemap_change = sitemap_xml_file_change(pages, any_ctx, gaps, served, robots_entry, sitemap_state, base, public)
    if sitemap_change is not None:
        changes.append(sitemap_change)
    return cms_site_file_changes(any_ctx, robots_change is not None, sitemap_change is not None, changes)


def cms_site_file_changes(any_ctx, want_robots, want_sitemap, static_changes):
    """On a CMS-backed client the products / posts live in the admin, so a static sitemap.xml / robots.txt goes stale:
    Hydrogen gets dynamic routes on the Storefront API (also whenever its routes.ts declares none), WordPress relies on
    core + modules/seo (only a disabled sitemap setting is changed), a Shopify theme or other CMS serves its own.
    A static stack keeps `static_changes`."""
    stack = client_stack(any_ctx)
    root = any_ctx.get('repo_root')
    if stack == 'shopify-hydrogen':
        return hydrogen_site_route_changes(root, want_sitemap or bool(root), want_robots or bool(root))
    if stack == 'wordpress':
        change = wordpress_sitemap_setting_change(root)
        return [change] if change is not None else []
    if stack is not None:
        return []
    return static_changes


def build_site(pages, *, origin=None, run_date=None):
    """site.json content for `pages` ({page id: PageContext})."""
    dupes = planned_duplicates(pages)
    platform_changes, shared_changes = merge_platform_changes(pages)
    clusters = topic_clusters(pages)
    changes = site_file_changes(pages, origin)
    return {'changes': platform_changes + changes, 'shared_template_changes': shared_changes, 'duplicates': dupes,
            'topic_clusters': clusters, 'client_inputs': [],  # always empty (kept for the output schema)
            'apply_order': [c['id'] for c in platform_changes] + ['pages/*: proposed changes', 'pages/*: blocked changes after their depends_on']}


class SiteWideChangeBuilder:
    """Tool: site-level changes (platform/prerender, redirects, sitemap/robots, duplicates) across pages."""

    def build(self, pages, *, origin=None, run_date=None):
        """site.json content for `pages` ({page id: PageContext with every check result of the page})."""
        return build_site(pages, origin=origin, run_date=run_date)
