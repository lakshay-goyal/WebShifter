"""Check (deterministic, spec C5): the URL structure of every crawled URL and of the route manifest.

The flow:
    scored_urls(ctx)            the page's own URL; the page that reports site-wide items also scores every URL of the
                                site model (`site_pages`), so each crawled URL is scored once per run
    url_findings(url, ...)      per-URL rules: uppercase, separators (_ %20 space), non-ASCII, path <= 60 chars,
                                <= 3 segments after the platform prefix, stop words, the researched primary keyword's
                                head term in the handle, no tracking/sort/filter parameters, Shopify handle <= 255
    site_findings(ctx, urls)    duplicate paths (/collections/x/products/y next to /products/y), the same content under
                                two URLs (site.duplicates), /x and /x/ both 200
    fixes (site-items page)     shopify: an admin_migration handle change whose admin entry carries the productUpdate
                                (collectionUpdate, pageUpdate, articleUpdate) + urlRedirectCreate text; wordpress: an
                                admin_migration `wp post update --post_name` paired (depends_on) with one code change
                                appending the 301s to agency.config.json `redirects.rules` (or a Redirection import
                                CSV when that plugin is installed); Hydrogen routes: `code` changes adding
                                noindex, follow to the non-content routes, and verify-only facts (catch-all 404,
                                missing pages/policies routes)
    PLATFORM_URL_RULES          what each platform lets change: on Shopify only the handle (admin); on WordPress the
                                post_name (admin) with redirects in code

It replaces the slug rules and trailing-slash advice of PageTechnicalBasicsCheck. No handle or slug change is emitted
without its redirect.
"""

from __future__ import annotations

import json
from pathlib import Path
import re
import unicodedata
from urllib.parse import parse_qsl, unquote, urlsplit

from seo_agents.seo_optimization.change_proposals import change_operations
from seo_agents.seo_optimization.change_proposals.change_record_v2 import stable_change_id
from seo_agents.seo_optimization.seo_check_framework.base_seo_check import BaseSeoCheck, check_result
from seo_agents.seo_optimization.seo_check_framework.page_context import HYPOTHESIS, PageContext
from seo_agents.seo_optimization.technical_seo_checks import client_code_edits as edits

CHECK = 'url_structure'
MAX_PATH_CHARS = 60
MAX_DEPTH = 3
URL_STOP_WORDS = frozenset({'and', 'the', 'of', 'a', 'for', 'to', 'in'})
ALLOWED_PARAMS = frozenset({'page'})
TEMPORARY = (302, 303, 307)
DYNAMIC_SEGMENT = re.compile(r'[\[\]{}<>*]|(?:^|/):')
FIXABLE_RULES = frozenset({'uppercase', 'separators', 'non_ascii', 'stop_words'})

PLATFORM_URL_RULES = {
    'shopify-hydrogen': {'prefixes': {'/products/': 'product', '/collections/': 'collection', '/pages/': 'page',
                                      '/blogs/': 'article', '/policies/': None},
                         'handle_max': 255, 'field': 'handle'},
    'wordpress': {'prefixes': {}, 'handle_max': 200, 'field': 'post_name'},
    'generic': {'prefixes': {}, 'handle_max': None, 'field': None},
}
PLATFORM_KEY = {'shopify': 'shopify-hydrogen', 'wordpress': 'wordpress'}
SHOPIFY_UPDATE = {
    'product': 'productUpdate(input: {{id: "{gid}", handle: "{new}"}})',
    'collection': 'collectionUpdate(input: {{id: "{gid}", handle: "{new}"}})',
    'page': 'pageUpdate(id: "{gid}", page: {{handle: "{new}"}})',
    'article': 'articleUpdate(id: "{gid}", article: {{handle: "{new}"}})',
    'blog': 'blogUpdate(id: "{gid}", blog: {{handle: "{new}"}})',
}
SHOPIFY_ADMIN_PLACE = {'product': 'Products', 'collection': 'Collections', 'page': 'Online Store > Pages',
                       'article': 'Online Store > Blog posts', 'blog': 'Online Store > Blog posts > Manage blogs'}
NON_CONTENT_ROUTE = re.compile(r'^(?:cart|account|search|checkout|login|logout|register|wishlist|orders)(?:/|$)|(?:^|/)checkout$')
ROBOTS_META = '{ name: "robots", content: "noindex, follow" }'
NEW_META_EXPORT = 'export function meta() {\n  return [' + ROBOTS_META + '];\n}\n\n'
CATCHALL_404 = re.compile(r'status:\s*404')
REDIRECTION_PLUGIN_DIR = 'wordpress/site/web/app/plugins/redirection'
REDIRECTION_CSV = 'context/seo/admin-migration/redirection-import.csv'
WP_CONFIG = 'agency.config.json'


# ---------------------------------------------------------------- per-URL rules
def split_platform_prefix(path, prefixes):
    """(prefix, rest of the path): the fixed platform prefix ('/products/') and the changeable part."""
    for prefix in prefixes:
        if path.startswith(prefix):
            return prefix, path[len(prefix):]
    return '', path


def slug_words(text):
    words = re.findall(r'[a-z0-9]+', unquote(str(text or '')).lower())
    return [w[:-1] if len(w) > 3 and w.endswith('s') and not w.endswith('ss') else w for w in words]


def url_findings(url, *, platform='generic', keyword=None):
    """[{rule, severity, detail?}] for one URL (path + query, origin ignored); [] for the root and dynamic patterns."""
    rules = PLATFORM_URL_RULES.get(platform) or PLATFORM_URL_RULES['generic']
    parts = urlsplit(str(url or '/'))
    path = parts.path or '/'
    if path == '/' or DYNAMIC_SEGMENT.search(path):
        return []
    _prefix, handle = split_platform_prefix(path, rules['prefixes'])
    segments = [s for s in handle.strip('/').split('/') if s]
    out = []

    def add(rule, severity, detail=None):
        out.append({'rule': rule, 'severity': severity, **({'detail': detail} if detail is not None else {})})

    if path != path.lower():
        add('uppercase', 'minor')
    if re.search(r'_|%20| ', path):
        add('separators', 'minor')
    if re.search(r'[^\x00-\x7f]|%[89a-f][0-9a-f]', path, re.I):
        add('non_ascii', 'minor')
    if len(path) > MAX_PATH_CHARS:
        add('length', 'minor', len(path))
    if len(segments) > MAX_DEPTH:
        add('depth', 'minor', len(segments))
    last = segments[-1] if segments else ''
    if rules['handle_max'] and len(unquote(last)) > rules['handle_max']:
        add('handle_length', 'major', len(unquote(last)))
    keyword_words = set(slug_words(keyword)) if keyword else set()
    stops = sorted({w for w in re.findall(r'[a-z0-9]+', unquote(last).lower()) if w in URL_STOP_WORDS} - keyword_words)
    if stops:
        add('stop_words', 'info', stops)
    head_terms = keyword_words - URL_STOP_WORDS
    if head_terms and not head_terms & set(slug_words(handle)):
        add('keyword_missing', 'major', keyword)
    params = {k for k, _ in parse_qsl(parts.query, keep_blank_values=True)}
    if params - ALLOWED_PARAMS:
        add('params', 'minor', sorted(params - ALLOWED_PARAMS))
    return out


def suggest_slug(slug, findings):
    """The fixed last segment: lowercase, ASCII, hyphens; stop words dropped when that rule fired. '' when not fixable."""
    rules = {f['rule'] for f in findings}
    text = unicodedata.normalize('NFKD', unquote(slug)).encode('ascii', 'ignore').decode().lower()
    words = [w for w in re.split(r'[^a-z0-9]+', text) if w]
    if 'stop_words' in rules:
        kept = [w for w in words if w not in URL_STOP_WORDS]
        words = kept or words
    return '-'.join(words)


# ---------------------------------------------------------------- which URLs, and site-wide findings
def own_keyword(ctx):
    """The researched primary keyword; an intent keyword only when it is not a model hypothesis."""
    plan = ctx.keyword_research_plan()
    if plan.get('primary'):
        return plan['primary']
    intent = ctx.intent()
    if intent.get('primary_query') and intent.get('query_source') not in (None, HYPOTHESIS):
        return intent['primary_query']
    return None


def path_of(url):
    try:
        parts = urlsplit(str(url or '/'))
    except ValueError:
        return str(url)
    return (parts.path or '/') + ('?' + parts.query if parts.query else '')


def scored_urls(ctx):
    """[(path, keyword or None)]: the own URL; with the site items also every live, indexable model URL."""
    own = path_of(ctx.get('url') or '/')
    urls = {own: own_keyword(ctx)}
    if ctx.reports_site_wide_items():
        pages = ctx.get('site_pages') if isinstance(ctx.get('site_pages'), dict) else {}
        for url, row in sorted(pages.items()):
            row = row if isinstance(row, dict) else {}
            if row.get('http_status') in (None, 200) and not row.get('noindex') and not row.get('redirects_to') \
                    and not row.get('template'):
                urls.setdefault(path_of(url), None)
    return list(urls.items())


def site_findings(ctx, paths):
    """{path: [finding]} for duplicate paths, duplicate content and /x vs /x/ (only with the site items)."""
    out = {}
    if not ctx.reports_site_wide_items():
        return out
    pages = ctx.get('site_pages') if isinstance(ctx.get('site_pages'), dict) else {}
    live = {path_of(u) for u, r in pages.items() if isinstance(r, dict) and r.get('http_status') in (None, 200)} | set(paths)
    for path in sorted(live):
        nested = re.match(r'^/collections/[^/]+(/products/[^/?]+)', path)
        if nested and nested.group(1) in live:
            out.setdefault(path, []).append({'rule': 'duplicate_path', 'severity': 'major', 'detail': nested.group(1)})
        if path != '/' and path.endswith('/') and path.rstrip('/') in live:
            for p in (path, path.rstrip('/')):
                out.setdefault(p, []).append({'rule': 'trailing_slash', 'severity': 'minor',
                                              'detail': 'both /x and /x/ answer 200'})
    for cluster in (ctx.get('site') or {}).get('duplicates') or []:
        urls = [path_of(u) for u in (cluster or {}).get('urls') or []] if isinstance(cluster, dict) else []
        for url in urls[1:]:
            out.setdefault(url, []).append({'rule': 'duplicate_content', 'severity': 'major', 'detail': urls[0]})
    return out


def trailing_slash_advice(ctx, advice):
    """The served trailing-slash probe (site-wide, once): duplicate 200s, inconsistent handling, a temporary redirect."""
    served = ctx.get('site_served') or {}
    slash = served.get('trailing_slash') if isinstance(served.get('trailing_slash'), dict) else {}
    if not slash or not ctx.reports_site_wide_items():
        return
    temporary = [s for s in slash.get('redirect_statuses') or [] if s in TEMPORARY]
    if slash.get('with_slash') == 200 and slash.get('without_slash') == 200:
        text, evidence = ('Both /path and /path/ return 200 (duplicate URLs); redirect one form permanently or rely on '
                          'a self-referencing canonical per route.'), {'sample': slash.get('sample')}
    elif slash.get('value') == 'inconsistent':
        text, evidence = (f'Trailing-slash handling is inconsistent (/x -> {slash.get("without_slash")}, /x/ -> '
                          f'{slash.get("with_slash")}); pick one form, serve it with 200 and 301/308 the other.'), \
            {'sample': slash.get('sample')}
    elif temporary:
        text, evidence = (f'The trailing-slash redirect is temporary ({", ".join(str(s) for s in temporary)}); make '
                          'it 301/308.'), {'sample': slash.get('sample'), 'redirects': slash.get('redirects')}
    else:
        return
    advice.append(change_operations.advice(ctx, CHECK, 'url.trailing_slash', text, impact='medium', evidence=evidence))


# ---------------------------------------------------------------- handle / slug changes
def _change(ctx, field, current, value, *, op, key, rationale, file=None, line=None, kind='literal', severity='minor',
            applier='code', depends_on=(), code=None, admin=None, extra=None):
    stable = stable_change_id('url', field, file or key, current, op)
    return change_operations.make_change(ctx, CHECK, field, current, value, op=op, rationale=rationale,
                                         target=edits.change_target(key, file, line=line, kind=kind), impact='medium',
                                         requirement='url', severity=severity, applier=applier, depends_on=depends_on,
                                         confidence=0.8, code=code, admin=admin,
                                         extra={'stable_id': stable, **(extra or {})})


def shopify_handle_change(ctx, path, findings):
    rules = PLATFORM_URL_RULES['shopify-hydrogen']
    prefix, rest = split_platform_prefix(urlsplit(path).path, rules['prefixes'])
    resource = rules['prefixes'].get(prefix)
    segments = [s for s in rest.strip('/').split('/') if s]
    if not resource or not segments:
        return None
    if prefix == '/blogs/' and len(segments) == 1:
        resource = 'blog'
    old = segments[-1]
    new = suggest_slug(old, findings)
    if not new or new == old:
        return None
    old_path = prefix + '/'.join(segments)
    new_path = prefix + '/'.join(segments[:-1] + [new])
    gid = f'<{resource} gid for handle {old}>'
    update = SHOPIFY_UPDATE[resource].format(gid=gid, new=new)
    redirect = f'urlRedirectCreate(urlRedirect: {{path: "{old_path}", target: "{new_path}"}})'
    mutation = f'mutation {{ {update} {{ userErrors {{ field message }} }} }}\n' \
               f'mutation {{ {redirect} {{ urlRedirect {{ id }} userErrors {{ field message }} }} }}'
    admin = {'platform': 'shopify', 'resource': resource, 'handle': old, 'field': 'handle', 'value': new,
             'type': 'handle', 'redirect': {'path': old_path, 'target': new_path, 'status': 301},
             'command': update + ' then ' + redirect, 'mutation': mutation,
             'where_in_admin': f'{SHOPIFY_ADMIN_PLACE[resource]} > {old} > Search engine listing > URL handle '
                               '(keep "Create a URL redirect" ticked)'}
    return _change(ctx, 'url.handle', old, new, op='admin_value', key=f'admin:shopify:{resource}:{old}', kind='cms',
                   applier='admin_migration', admin=admin, severity='minor',
                   extra={'url': old_path, 'new_url': new_path, 'findings': [f['rule'] for f in findings]},
                   rationale=f'{old_path} breaks the URL rules ({", ".join(f["rule"] for f in findings)}); on Shopify only '
                             f'the handle can change. The admin entry renames it and creates the 301 from {old_path}.')


def wordpress_slug_plan(path, findings):
    parts = urlsplit(path).path
    segments = [s for s in parts.strip('/').split('/') if s]
    if not segments or segments[0] in ('app', 'wp-admin', 'wp-content', 'wp-json'):
        return None
    old = segments[-1]
    new = suggest_slug(old, findings)
    if not new or new == old:
        return None
    slash = '/' if parts.endswith('/') else ''
    return {'old': old, 'new': new, 'from': '/' + '/'.join(segments) + slash,
            'to': '/' + '/'.join(segments[:-1] + [new]) + slash, 'findings': [f['rule'] for f in findings]}


def _reindent(text, indent):
    return text.replace('\n', '\n' + indent)


def wordpress_redirect_change(ctx, plans):
    """One code change with every 301 of this run: agency.config.json redirects.rules, else a Redirection CSV."""
    root = ctx.get('repo_root')
    if not root:
        return None
    rules = [{'from': p['from'], 'to': p['to'], 'status': 301} for p in plans]
    rationale = 'Every renamed slug keeps its old URL as a 301 (' + ', '.join(f'{p["from"]} -> {p["to"]}' for p in plans) + ')'
    if (Path(root) / REDIRECTION_PLUGIN_DIR).is_dir() or '"wpackagist-plugin/redirection"' in \
            (edits.read_client_file(root, 'composer.json') or '') + (edits.read_client_file(root, 'wordpress/site/composer.json') or ''):
        content = 'source,target,regex,code\n' + ''.join(f'{r["from"]},{r["to"]},0,301\n' for r in rules)
        code = {'file': REDIRECTION_CSV, 'file_sha256': '', 'old_snippet': '', 'new_snippet': content}
        return _change(ctx, 'url.redirects', None, content, op='create_file', key='site:wp-redirection-csv',
                       file=REDIRECTION_CSV, code=code, extra={'v2_op': 'create_file'},
                       rationale=rationale + '; import the CSV in Tools > Redirection > Import.')
    text = edits.read_client_file(root, WP_CONFIG)
    block = re.search(r'"redirects"\s*:\s*\{', text or '')
    rules_at = re.compile(r'"rules"\s*:\s*\[').search(text, block.end()) if block else None
    if not rules_at:
        return None
    bracket = rules_at.end() - 1
    try:
        existing, end = json.JSONDecoder().raw_decode(text, bracket)
    except ValueError:
        return None
    known = {r.get('from') for r in existing if isinstance(r, dict)}
    merged = list(existing) + [r for r in rules if r['from'] not in known]
    if len(merged) == len(existing):
        return None
    line_start = text.rfind('\n', 0, rules_at.start()) + 1
    indent = re.match(r'[ \t]*', text[line_start:]).group(0)
    old = text[block.start():end]
    new = text[block.start():bracket] + _reindent(json.dumps(merged, indent=2), indent)
    code = edits.code_edit(root, WP_CONFIG, old, new)
    if code is None:
        return None
    return _change(ctx, 'url.redirects', old, new, op='set_json', key='site:wp-redirect-rules', file=WP_CONFIG,
                   line=code['line'], code=code, extra={'v2_op': 'replace_snippet', 'follow_up': 'bun bin/agency.mjs sync'},
                   rationale=rationale + '; modules/redirects reads redirects.rules with no PHP change.')


def wordpress_changes(ctx, plans):
    redirect = wordpress_redirect_change(ctx, plans)
    if redirect is None:
        return []  # never a slug change without its redirect
    changes = [redirect]
    for plan in plans:
        command = (f'wp post update $(wp post list --post_type=any --name={plan["old"]} --field=ID) '
                   f'--post_name={plan["new"]}')
        changes.append(_change(ctx, 'url.slug', plan['old'], plan['new'], op='admin_value',
                               key=f'admin:wordpress:post:{plan["old"]}', kind='cms', applier='admin_migration',
                               depends_on=(redirect['id'],),
                               admin={'platform': 'wordpress', 'resource': 'post', 'handle': plan['old'],
                                      'field': 'post_name', 'value': plan['new'], 'command': command,
                                      'where_in_admin': 'Edit post/page > Permalink (slug)'},
                               extra={'url': plan['from'], 'new_url': plan['to'], 'findings': plan['findings']},
                               rationale=f'{plan["from"]} breaks the URL rules ({", ".join(plan["findings"])}); the slug '
                                         f'is post_name (admin), its 301 is the paired redirect change.'))
    return changes


# ---------------------------------------------------------------- Hydrogen route-level rules
def route_rows(root, app_dir):
    text = edits.read_client_file(root, app_dir + '/routes.ts') or ''
    rows = [{'path': m.group(1), 'file': app_dir + '/' + m.group(2)}
            for m in re.finditer(r'\broute\(\s*["\']([^"\']+)["\']\s*,\s*["\']([^"\']+)["\']', text)]
    rows += [{'path': '', 'file': app_dir + '/' + m.group(1)} for m in re.finditer(r'\bindex\(\s*["\']([^"\']+)["\']', text)]
    return rows


def noindex_route_change(ctx, row):
    root = ctx['repo_root']
    text = edits.read_client_file(root, row['file'])
    if text is None or re.search(r'["\']robots["\']', text):
        return None
    meta = re.search(r'export\s+(?:async\s+)?(?:function\s+meta\b|const\s+meta\b)', text)
    if meta:
        ret = re.compile(r'return\s*\[').search(text, meta.end())
        if not ret:
            return None
        line_end = text.find('\n', ret.end())
        line_end = len(text) if line_end < 0 else line_end
        old = text[meta.start():line_end]
        after = text[ret.end():line_end]
        if after.strip():
            new = text[meta.start():ret.end()] + ROBOTS_META + ', ' + after.lstrip()
        else:
            indent = re.match(r'[ \t]*', text[text.rfind('\n', 0, ret.start()) + 1:]).group(0) + '  '
            new = text[meta.start():ret.end()] + '\n' + indent + ROBOTS_META + ','
    else:
        first = re.search(r'^export\s', text, re.M)
        if not first:
            return None
        a, b = edits.unique_line_block(text, text[:first.start()].count('\n') + 1)
        lines = text.split('\n')
        old = '\n'.join(lines[a:b + 1])
        new = NEW_META_EXPORT + old
    code = edits.code_edit(root, row['file'], old, new)
    if code is None:
        return None
    return _change(ctx, 'url.robots_noindex', old, new, op='insert_node', key='route-noindex:' + row['file'],
                   file=row['file'], line=code['line'], code=code, extra={'v2_op': 'insert_snippet', 'route': row['path']},
                   rationale=f'/{row["path"]} is not a content page; it should not be indexed (noindex, follow) and '
                             'sets no robots meta.')


ROUTE_PATH_CALL = re.compile(r'\broute\(\s*(["\'])([^"\']+)\1')


def route_path_changes(ctx, app_dir):
    """Code-defined route paths (routes.ts `route("Shop_All", ...)`) linted like crawled URLs: a static segment that
    breaks a fixable rule (uppercase, separators, non-ASCII, stop words) is renamed in place; params stay as they are."""
    root = ctx['repo_root']
    rel = app_dir + '/routes.ts'
    text = edits.read_client_file(root, rel) or ''
    out = []
    for match in ROUTE_PATH_CALL.finditer(text):
        path = match.group(2)
        segments = path.strip('/').split('/')
        new_segments, rules = [], []
        for seg in segments:
            if not seg or seg[0] in ':*$(' or re.search(r'[.\[\]?]', seg):
                new_segments.append(seg)
                continue
            found = [f for f in url_findings('/' + seg) if f['rule'] in FIXABLE_RULES]
            fixed = suggest_slug(seg, found) if found else ''
            new_segments.append(fixed or seg)
            rules += [f['rule'] for f in found] if fixed and fixed != seg else []
        new_path = ('/' if path.startswith('/') else '') + '/'.join(new_segments)
        if not rules or new_path == path:
            continue
        old_call, new_call = match.group(0), match.group(0).replace(path, new_path, 1)
        code = edits.code_edit(root, rel, old_call, new_call)
        if code is None:
            continue
        out.append(_change(ctx, 'url.route_path', path, new_path, op='set_text', key='route-path:' + path, file=rel,
                           line=code['line'], code=code, extra={'v2_op': 'replace_snippet', 'route': path},
                           rationale=f'Route path /{path} breaks the URL rules ({", ".join(sorted(set(rules)))}): paths '
                                     f'should be lowercase, hyphen-separated words without stop words; serve it as '
                                     f'/{new_path.lstrip("/")} and add a 301 from the old path (Shopify admin URL '
                                     'redirect) if it was ever linked.'))
    return out


def hydrogen_route_rules(ctx, changes, advice):
    """noindex on non-content routes (code), catch-all 404 kept (verify), pages/policies routes missing (advice)."""
    root = ctx.get('repo_root')
    facts = {'noindex_routes': [], 'catchall_404': None, 'missing_routes': []}
    for app_dir in edits.hydrogen_app_dirs(root):
        rows = route_rows(root, app_dir)
        for row in rows:
            if NON_CONTENT_ROUTE.search(row['path']):
                change = noindex_route_change(ctx, row)
                facts['noindex_routes'].append({'route': '/' + row['path'], 'file': row['file'], 'change': bool(change)})
                if change:
                    changes.append(change)
            if row['path'] == '*':
                facts['catchall_404'] = bool(CATCHALL_404.search(edits.read_client_file(root, row['file']) or ''))
                if not facts['catchall_404']:
                    advice.append(change_operations.advice(
                        ctx, CHECK, 'url.catchall_404', f'{row["file"]} no longer throws a 404 for unknown URLs (soft '
                        '404); keep `throw new Response("Not Found", { status: 404 })` in its loader.', impact='high',
                        evidence={'file': row['file']}))
        changes += route_path_changes(ctx, app_dir)
        declared = {r['path'] for r in rows}
        linked = {path_of(l.get('href')).split('/')[1] for l in ctx.get('links') or []
                  if isinstance(l, dict) and re.match(r'^/(?:pages|policies)/', path_of(l.get('href')))}
        linked |= {p.split('/')[1] for p in (ctx.get('site_pages') or {}) if re.match(r'^/(?:pages|policies)/', str(p))}
        for kind in sorted(linked):
            if f'{kind}/:handle' not in declared:
                facts['missing_routes'].append(f'{kind}/:handle')
                advice.append(change_operations.advice(
                    ctx, CHECK, 'url.missing_route', f'The site links to /{kind}/... but {app_dir}/routes.ts has no '
                    f'route("{kind}/:handle", "routes/{kind[:-1] if kind == "pages" else "policy"}.tsx"); admin '
                    f'{kind} have no URL.', impact='medium', evidence={'routes': f'{app_dir}/routes.ts'}))
    return facts


# ---------------------------------------------------------------- URLs declared in agency.config.json
AGENCY_CONFIG = 'agency.config.json'


def title_slug(title):
    """WordPress sanitize_title(): the slug a declared page title becomes (accents dropped, lowercase, hyphens)."""
    text = unicodedata.normalize('NFKD', str(title)).encode('ascii', 'ignore').decode()
    text = re.sub(r'[^\w\s-]', '', text.lower()).replace('_', '-')
    return re.sub(r'[\s-]+', '-', text).strip('-')


def declared_url_advice(ctx, rows):
    """One located advice per URL whose page is declared by title in agency.config.json `site.pages`: the slug comes
    from that line, so the finding points at it (and the rename, a title or slug change, starts there)."""
    root = ctx.get('repo_root')
    text = edits.read_client_file(root, AGENCY_CONFIG) if root else None
    if not text:
        return []
    lines = {}
    for number, line in enumerate(text.splitlines(), 1):
        for title in re.findall(r'"((?:[^"\\]|\\.)+)"', line):
            lines.setdefault(title_slug(title), (number, title))
    out = []
    for row in rows:
        last = [s for s in urlsplit(row['url']).path.split('/') if s][-1:] or ['']
        hit = lines.get(unquote(last[0]).lower()) if last[0] else None
        if not hit:
            continue
        number, title = hit
        rules = ', '.join(f['rule'] + (f' ({", ".join(f["detail"])})' if f['rule'] == 'stop_words' and f.get('detail') else '')
                          for f in row['findings'])
        stop = ' (drop the stop words from the slug)' if any(f['rule'] == 'stop_words' for f in row['findings']) else ''
        out.append(change_operations.advice(
            ctx, CHECK, 'url.declared_slug', f'{row["url"]} breaks the URL rules: {rules}{stop}. Its slug comes from the '
            f'page title "{title}" declared in {AGENCY_CONFIG}; shorten the title or set an explicit slug, and add a 301 '
            'from the old URL.', impact='low',
            evidence={'file': AGENCY_CONFIG, 'line': number, 'url': row['url'], 'findings': [f['rule'] for f in row['findings']]}))
    return out


# ---------------------------------------------------------------- the check
def check_url_structure(ctx, prior=None, writer=None):
    ctx = PageContext.of(ctx, prior)
    client = edits.client_platform_of(ctx)
    platform = PLATFORM_KEY.get(client, 'generic')
    scored = scored_urls(ctx)
    extra = site_findings(ctx, [p for p, _ in scored])
    rows = []
    for path, keyword in scored:
        findings = url_findings(path, platform=platform, keyword=keyword) + extra.get(path, [])
        rows.append({'url': path, 'pass': not findings, 'findings': findings})
    changes, advice = [], []
    site_items = ctx.reports_site_wide_items()
    if site_items:
        fixable = [(r['url'], [f for f in r['findings'] if f['rule'] in FIXABLE_RULES]) for r in rows]
        fixable = [(u, f) for u, f in fixable if f]
        if platform == 'shopify-hydrogen':
            changes += [c for c in (shopify_handle_change(ctx, u, f) for u, f in fixable) if c]
        elif platform == 'wordpress':
            plans = [p for p in (wordpress_slug_plan(u, f) for u, f in fixable) if p]
            if plans:
                changes += wordpress_changes(ctx, plans)
        trailing_slash_advice(ctx, advice)
    routes = hydrogen_route_rules(ctx, changes, advice) if site_items and platform == 'shopify-hydrogen' else {}
    fixed = {c.get('url') for c in changes if c.get('url')}
    pending = [r for r in rows if r['findings'] and r['url'] not in fixed]
    if pending and site_items:
        advice += declared_url_advice(ctx, pending)
    if pending:
        advice.append(change_operations.advice(
            ctx, CHECK, 'url.structure', f'{len(pending)} URL(s) break the URL rules (lowercase, hyphens, <= '
            f'{MAX_PATH_CHARS} chars, <= {MAX_DEPTH} levels, no stop words or tracking parameters, the primary keyword '
            'in the handle, one URL per content); a renamed URL needs a 301.',
            impact='medium' if any(f['severity'] == 'major' for r in pending for f in r['findings']) else 'low',
            evidence=[{'url': r['url'], 'findings': [f['rule'] for f in r['findings']]} for r in pending[:20]]))
    return check_result(data={'platform': platform, 'urls': rows, 'routes': routes,
                              'passed': sum(r['pass'] for r in rows), 'total': len(rows)},
                        changes=changes, advice=advice)


class UrlStructureCheck(BaseSeoCheck):
    """Check: URL structure of every crawled URL and the route manifest (deterministic, requirement `url`)."""

    name = 'url_structure'
    skill = 'url-structure'
    seo_category = 'technical'
    uses_model = False
    depends_on = ()

    def run(self, ctx, prior, writer):
        return check_url_structure(ctx, prior, writer)
