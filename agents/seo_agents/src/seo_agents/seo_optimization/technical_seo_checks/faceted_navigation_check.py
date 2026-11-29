"""FacetedNavigationCheck (spec D5, check id 'faceted_navigation'): filter / sort / cursor URLs on collection routes.

Policy (shared with the client helper `collectionIndexing` in app/lib/seo.ts):
    facet present (filter.*, sort_by, reverse; WooCommerce orderby, filter_*, min_price, max_price, rating_filter,
    query_type_*)  -> canonical = the path without query, robots noindex, follow
    cursor only (?after=)  -> self-canonical (after kept), noindex, follow (index, follow with SEO_PAGINATION_INDEXABLE)
    plain collection       -> indexable, self-canonical
rel=prev/next is never required (Google ignores it).

    check(model_pages, repo_root=None) -> {'findings': [...], 'changes': [C1 records]}
Crawl rules read each page's url / raw_url(s) / final_url with its head canonical and robots; static rules read the
collection route source (pagination must be an <a href>, not a button-only "load more" or infinite scroll).
"""

from __future__ import annotations

import re
from urllib.parse import parse_qsl, urlsplit

from seo_agents.seo_optimization.technical_seo_checks import client_source
from seo_agents.seo_optimization.technical_seo_checks.c1_records import change_id, code_change
from seo_agents.utils.config import setting_flag

CHECK_ID = 'faceted_navigation'
WOO_FACETS = ('orderby', 'min_price', 'max_price', 'rating_filter')


def is_facet_param(key):
    return (key.startswith(('filter.', 'filter_', 'query_type_')) or key in ('sort_by', 'reverse') or key in WOO_FACETS)


def classify(url):
    keys = [k for k, _ in parse_qsl(urlsplit(url).query, keep_blank_values=True)]
    if any(is_facet_param(k) for k in keys):
        return 'facet'
    if 'after' in keys or 'page' in keys:
        return 'cursor'
    return 'plain'


def _field(page, name):
    value = (page.get('head') or {}).get(name)
    return str((value.get('value') if isinstance(value, dict) else value) or '')


def _urls(page):
    urls = [page.get('url'), page.get('raw_url'), *(page.get('raw_urls') or []), (page.get('http') or {}).get('final_url')]
    return list(dict.fromkeys(u for u in urls if u and '?' in u))


def check(model_pages, repo_root=None):
    findings, changes = [], []
    cursor_indexable = setting_flag('SEO_PAGINATION_INDEXABLE')
    for page in model_pages or []:
        canonical, robots = _field(page, 'canonical'), _field(page, 'robots').lower()
        for url in _urls(page):
            kind = classify(url)
            path = urlsplit(url).path or '/'
            canonical_path = urlsplit(canonical).path if canonical else ''
            canonical_query = urlsplit(canonical).query if canonical else ''
            if kind == 'facet':
                problems = []
                if 'noindex' not in robots:
                    problems.append('no noindex')
                if not canonical or canonical_query or canonical_path.rstrip('/') != path.rstrip('/'):
                    problems.append(f'canonical {canonical or "missing"} is not the query-free path {path}')
                if problems:
                    findings.append({'check': CHECK_ID, 'rule': 'facet_url_indexable', 'severity': 'high', 'url': url,
                                     'message': 'faceted URL: ' + '; '.join(problems)})
            elif kind == 'cursor':
                if canonical and not canonical_query and canonical_path.rstrip('/') == path.rstrip('/'):
                    findings.append({'check': CHECK_ID, 'rule': 'cursor_canonical_to_page_one', 'severity': 'medium',
                                     'url': url, 'message': 'cursor page canonicalizes to page 1 although its content '
                                                            'differs; use a self-canonical'})
                if not cursor_indexable and 'noindex' not in robots:
                    findings.append({'check': CHECK_ID, 'rule': 'cursor_url_indexable', 'severity': 'low', 'url': url,
                                     'message': 'cursor page is indexable; its URL is unstable (noindex, follow)'})
    if repo_root:
        app = client_source.hydrogen_app_dir(repo_root)
        if app:
            static_findings, edit = hydrogen_source_rules(repo_root, app)
            findings += static_findings
            changes += edit
    return {'check': CHECK_ID, 'findings': findings, 'changes': changes}


def hydrogen_source_rules(root, app):
    findings, changes = [], []
    browse = ''.join(client_source.read_text(root, f'{app}/{rel}') or '' for rel in
                     ('routes/collection.tsx', 'components/CollectionBrowse.tsx'))
    cursor_link = bool(re.search(r'after=|\.set\(\s*["\']after["\']', browse)) and bool(re.search(r'\b(to|href)=\{', browse))
    if re.search(r'load more', browse, re.I) and not cursor_link:
        findings.append({'check': CHECK_ID, 'rule': 'pagination_not_a_link', 'severity': 'high',
                         'file': f'{app}/components/CollectionBrowse.tsx',
                         'message': '"Load more" has no crawlable <a href="?after=..."> fallback'})
    if 'IntersectionObserver' in browse and not cursor_link:
        findings.append({'check': CHECK_ID, 'rule': 'infinite_scroll_without_link', 'severity': 'high',
                         'file': f'{app}/components/CollectionBrowse.tsx',
                         'message': 'infinite scroll with no paginated link for crawlers'})
    rel = f'{app}/routes/collection.tsx'
    text = client_source.read_text(root, rel)
    if not text or 'collectionIndexing' in text:
        return findings, changes
    meta = re.search(r'export function meta\(\{([^}]*)\}: Route\.MetaArgs\) \{\n(.*?)\n  \];\n\}\n', text, re.S)
    route_import = re.search(r'import type \{ Route \} from "\./\+types/collection";\n', text)
    if not meta or not route_import:
        findings.append({'check': CHECK_ID, 'rule': 'facet_meta_missing', 'severity': 'high', 'file': rel,
                         'message': 'collection meta() has no canonical / robots policy; add collectionIndexing()'})
        return findings, changes
    args = [a.strip() for a in meta.group(1).split(',') if a.strip()]
    if 'location' not in args:
        args.insert(0, 'location')
    body = meta.group(2)
    head, _, rest = body.partition('  return [\n')
    new_meta = (f'export function meta({{ {", ".join(args)} }}: Route.MetaArgs) {{\n{head}'
                '  const origin = (matches[0]?.loaderData as { canonicalOrigin?: string } | undefined)?.canonicalOrigin;\n'
                '  const idx = collectionIndexing(origin ?? "https://localhost", location.pathname, location.search);\n'
                f'  return [\n{rest}\n'
                '    ...(origin ? [{ tagName: "link", rel: "canonical", href: idx.canonical }] : []),\n'
                '    ...(idx.robots ? [{ name: "robots", content: idx.robots }] : []),\n  ];\n}\n')
    if 'matches' not in args:
        return findings, changes
    seo_dep = change_id('hydrogen_plumbing_file', 'create', f'{app}/lib/seo.ts')
    first = code_change(rule='facet_meta_import', repo_root=root, file=rel, old_snippet=route_import.group(0),
                        new_snippet='import { collectionIndexing } from "~/lib/seo";\n' + route_import.group(0),
                        op='insert_snippet', requirement='url', field='import', depends_on=[seo_dep],
                        rationale='collectionIndexing() lives in app/lib/seo.ts (D4).')
    changes += [first, code_change(
        rule='facet_meta', repo_root=root, file=rel, old_snippet=meta.group(0), new_snippet=new_meta,
        requirement='url', severity='major', field='head.canonical', depends_on=[first['id']],
        rationale='Every filter / sort / cursor URL renders a 200 with the same title and no canonical or robots; the '
                  'shared policy canonicalizes facets to the plain collection and keeps them noindex, follow.')]
    return findings, changes


class FacetedNavigationCheck:
    name = CHECK_ID

    def run(self, model_pages, repo_root=None):
        return check(model_pages, repo_root)
