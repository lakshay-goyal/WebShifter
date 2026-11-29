"""Which pages steps 4 and 5 work on: real, reachable pages only, filtered and capped the same way for every stage."""

from __future__ import annotations

import re

from seo_agents.exploration_report_reader.site_page_status_map import page_record_has_noindex

# Routes that exist for the shopper's session or the team's tooling, never to rank: cart / checkout / account / login /
# search / order pages and internal design tooling (design-system, design-preview, sections, styleguide). Matched on
# any path segment, so '/email-automation/checkout' and '/account/whatsapp-link' count too.
UTILITY_OR_INTERNAL_PATH_SEGMENT = re.compile(
    r'(?:^|/)(?:cart|basket|checkout|account|accounts|my-account|login|log-in|logout|sign-in|signin|sign-up|signup'
    r'|register|password|reset-password|forgot-password|search|order-confirmation|order-received|orders|wishlist'
    r'|design-system|design-preview|sections|styleguide|style-guide|storybook|preview|admin|wp-admin|wp-login\.php'
    r'|dashboard|api)(?:/|$)', re.I)


def utility_or_internal(page):
    """True for pages keyword research must skip: noindex (meta robots / X-Robots-Tag), rows the page inventory marks
    utility or internal (kind 'utility', `internal_candidate`), and cart/account/checkout/search/design-tool paths."""
    if page_record_has_noindex(page):
        return True
    if page.get('kind') in {'utility', 'internal'} or page.get('internal_candidate') or page.get('utility'):
        return True
    path = str(page.get('url') or page.get('route') or '').split('?')[0].split('#')[0]
    return bool(UTILITY_OR_INTERNAL_PATH_SEGMENT.search(path))


def keyword_target(page):
    """A page keyword research may assign keywords to: selectable and neither utility, internal nor noindex."""
    return selectable(page) and not utility_or_internal(page)


def selectable(page):
    """Real pages only: no route templates, no non-page rows, no 4xx/5xx responses (same rule for every stage)."""
    status = (page.get('http') or {}).get('http_status')
    return page.get('instance_status') != 'template' and page.get('kind', 'page') == 'page' \
        and not (isinstance(status, int) and status >= 400)


def select_page_ids(reports, only, limit, *, keep=selectable):
    """`keep` page ids (default: selectable) in page_rows() order, filtered to `only` (ids or URLs; empty = all),
    capped at `limit` (the filter runs before the cap)."""
    return [r['id'] for r in reports.page_rows() if r['id'] in reports.pages and keep(reports.pages[r['id']])
            and (not only or r['id'] in only or r.get('url') in only)][:limit]
