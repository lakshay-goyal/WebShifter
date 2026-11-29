"""InternalLinkGraphPlanner (spec D3, check id 'internal_link_graph'): one site-level link plan after exploration.

It reads the crawled link graph (`links.out`, `links.in`, click depth, robots, HTTP status), simulates candidate
placements and keeps those that reduce orphans and click depth under per-page caps.

    template placement   a code change that adds links on every page of a template (preferred: one edit, many links)
    content placement    an admin-migration entry (menu item, link in a description); the agent never writes it

Strategies, in order: related products (productRecommendations instead of `products(first: 9)`), product breadcrumbs
(Home > first collection > product, which also gives every product a collection hub link), related collections (a
new `related-collections` collection layout module), menus (content: collections still orphaned or deeper than 3
clicks), link rewrites for redirected URLs (content, from D7's redirects.json). Blog -> product needs the D4 article
routes and is reported as not applicable until articles are crawled.

Constraints: at most SEO_LINKS_MAX_NEW_PER_PAGE (5) new template links and 3 content links per page; never to a
noindex, non-200, redirected, /cart, /account, /search or preview target; never to itself; a content anchor is the
target's primary keyword, then a secondary one, then its title; an anchor goes to one target only, at most twice.

    plan(model_pages, site=None, keyword_plan=None, redirects=None) -> LinkPlan (dict)
    write(out_root, plan)  internal-links/plan.json + summary.md, admin-migration/internal-links.json and
                           admin-migration/scripts/shopify-menus.mjs (or wp-menus.sh); nothing is executed
    simulate(graph, placements)  edges added -> (orphans, depth histogram)
"""

from __future__ import annotations

import json
import re
from collections import deque
from pathlib import Path
from urllib.parse import urljoin, urlsplit

from seo_agents.seo_optimization.technical_seo_checks import client_source
from seo_agents.seo_optimization.technical_seo_checks.c1_records import code_change, snippet_at
from seo_agents.utils.config import setting_int

CHECK_ID = 'internal_link_graph'
EXCLUDED_PREFIXES = ('/cart', '/account', '/search', '/design-preview', '/design-system', '/sections', '/checkout',
                     '/checkouts', '/email-automation', '/api', '/my-account', '/wp-admin')
CONTENT_CAP = 3
DEPTH_BUCKETS = ('0-1', '2', '3', '4+')


def _path(url):
    path = urlsplit(url or '').path or '/'
    return path if path == '/' else path.rstrip('/') or '/'


def _robots(page):
    robots = (page.get('head') or {}).get('robots')
    return str((robots.get('value') if isinstance(robots, dict) else robots) or '').lower()


def page_kind(url):
    if re.match(r'^/products?/[^/:]+$', url):
        return 'product'
    if re.match(r'^/(collections|product-category)/[^/:]+$', url):
        return 'collection'
    if re.match(r'^/blogs/[^/]+/[^/]+$', url):
        return 'article'
    return 'other'


def linkable(page):
    url = page['url']
    status = ((page.get('http') or {}).get('status') or (page.get('http') or {}).get('http_status'))
    redirected = bool((page.get('http') or {}).get('redirect_chain'))
    return not ('noindex' in _robots(page) or (status and status != 200) or redirected
                or url.startswith(EXCLUDED_PREFIXES) or ':' in url or '*' in url)


def build_graph(model_pages):
    """{'nodes': {url: page}, 'edges': {source: set(targets)}} over concrete pages, internal links only."""
    nodes = {p['url']: p for p in model_pages if p.get('url') and p.get('instance_status') != 'template'}
    edges = {url: set() for url in nodes}
    for url, page in nodes.items():
        for link in (page.get('links') or {}).get('out') or []:
            if link.get('kind') not in (None, 'internal'):
                continue
            href = link.get('href') or link.get('served_href') or link.get('resolved')
            if not href or href.startswith(('mailto:', 'tel:', '#')):
                continue
            target = _path(urljoin('https://site' + url, href))
            if target in nodes and target != url:
                edges[url].add(target)
        for source in (page.get('links') or {}).get('in') or []:
            origin = _path(source.get('from')) if isinstance(source, dict) else None
            if origin in nodes and origin != url:
                edges[origin].add(url)
    return {'nodes': nodes, 'edges': edges}


def depth_histogram(depths, urls):
    hist = dict.fromkeys(DEPTH_BUCKETS, 0)
    for url in urls:
        d = depths.get(url)
        hist['4+' if d is None or d >= 4 else ('0-1' if d <= 1 else str(d))] += 1
    return hist


def simulate(graph, placements=()):
    """(orphans, depths, histogram) after adding every placement's edges. Orphan: no inbound edge (home excluded)."""
    edges = {u: set(t) for u, t in graph['edges'].items()}
    for placement in placements:
        for source, target in placement.get('edges') or []:
            if source in edges and target in graph['nodes'] and source != target:
                edges[source].add(target)
    inbound = {u: 0 for u in graph['nodes']}
    for targets in edges.values():
        for t in targets:
            inbound[t] += 1
    indexable = [u for u, p in graph['nodes'].items() if linkable(p) or u == '/']
    orphans = sorted(u for u in indexable if u != '/' and not inbound[u])
    depths, queue = {'/': 0} if '/' in edges else {}, deque(['/'] if '/' in edges else [])
    while queue:
        url = queue.popleft()
        for t in sorted(edges.get(url, ())):
            if t not in depths:
                depths[t] = depths[url] + 1
                queue.append(t)
    return orphans, depths, depth_histogram(depths, indexable)


def collection_membership(graph):
    """{collection url: [product urls]} from product links found on each crawled collection page."""
    out = {}
    for url, targets in graph['edges'].items():
        if page_kind(url) == 'collection':
            out[url] = sorted(t for t in targets if page_kind(t) == 'product')
    return out


class InternalLinkGraphPlanner:
    name = CHECK_ID

    def __init__(self, repo_root=None, platform=None, max_new_per_page=None):
        self.root = repo_root
        self.platform = platform or (client_source.detect_platform(repo_root) if repo_root else None)
        self.cap = max_new_per_page or setting_int('SEO_LINKS_MAX_NEW_PER_PAGE') or 5

    # ------------------------------------------------------------------ plan
    def plan(self, model_pages, site=None, keyword_plan=None, redirects=None):
        graph = build_graph(model_pages)
        nodes = graph['nodes']
        targets_ok = {u for u, p in nodes.items() if linkable(p)}
        products = sorted(u for u in targets_ok if page_kind(u) == 'product')
        collections = sorted(u for u in targets_ok if page_kind(u) == 'collection')
        members = collection_membership(graph)
        primary = {}
        for coll in collections:
            for prod in members.get(coll, []):
                primary.setdefault(prod, coll)
        added = {u: 0 for u in nodes}
        placements = []

        def take(edges, per_page_cap):
            kept, used = [], {}
            for s, t in edges:
                if t not in targets_ok or s == t or s not in nodes:
                    continue
                if added[s] + used.get(s, 0) >= per_page_cap:
                    continue
                if t in graph['edges'].get(s, ()):
                    continue  # already linked
                used[s] = used.get(s, 0) + 1
                kept.append((s, t))
            for s, _ in kept:
                added[s] += 1
            return kept

        # 1. related products. Simulated as a ring: products of a collection sit together, products no collection
        #    lists are interleaved between them (round-robin), and each product links to the next ones in the ring.
        groups = {}
        for prod in products:
            groups.setdefault(primary.get(prod, '~'), []).append(prod)
        ring, queues = [], [list(groups[k]) for k in sorted(groups)]
        while any(queues):
            for queue in queues:
                if queue:
                    ring.append(queue.pop(0))
        related_edges = []
        if len(ring) > 1:
            limit = min(4, self.cap, len(ring) - 1)
            for i, prod in enumerate(ring):
                related_edges += [(prod, ring[(i + k) % len(ring)]) for k in range(1, limit + 1)]
            placements.append(self._template('related_products', take(related_edges, self.cap),
                                             'Related products are the first products of the store on every PDP; '
                                             'productRecommendations(intent: RELATED) links each product to its own '
                                             'neighbours.'))
        # 2. product breadcrumbs: product -> primary collection (and a hub link for every product with a collection)
        crumb_edges = [(prod, primary[prod]) for prod in products if prod in primary]
        if crumb_edges:
            placements.append(self._template('product_breadcrumbs', take(crumb_edges, self.cap),
                                             'No breadcrumbs on product pages: Home > collection > product links every '
                                             'product back to its hub (BreadcrumbList JSON-LD).'))
        # 3. related collections: collections sharing products
        rc_edges = []
        for coll in collections:
            mine = set(members.get(coll, []))
            scored = sorted(((len(mine & set(members.get(o, []))), o) for o in collections if o != coll), reverse=True)
            rc_edges += [(coll, o) for score, o in scored[:4] if score > 0]
        if rc_edges:
            placements.append(self._template('related_collections', take(rc_edges, self.cap),
                                             'No related-collections module: a collection layout module bound to the '
                                             'custom.related_collections metafield links collections that share products.'))
        placements = [p for p in placements if p['edges']]
        orphans_mid, depths_mid, _ = simulate(graph, placements)
        # 4. menus (content): collections still orphaned or deeper than 3 clicks
        anchors = AnchorBook(keyword_plan)
        content = []
        menu_targets = [c for c in collections if c in orphans_mid or (depths_mid.get(c) or 99) > 3][:CONTENT_CAP]
        for coll in menu_targets:
            anchor = anchors.take(coll, nodes[coll])
            if not anchor:
                continue
            content.append({'kind': 'menu_item', 'placement': 'content', 'source': '*', 'target': coll, 'anchor': anchor,
                            'where': self._menu_where(), 'add': {'title': anchor, 'url': coll},
                            'reason': f'orphan or deep collection (click depth {depths_mid.get(coll, "unreachable")} -> 1)',
                            'script': 'scripts/' + self._menu_script_name(),
                            'edges': [('/', coll)]})
        # 5. product -> collection hub for products no collection lists (admin: add it to a collection)
        for prod in products:
            if prod not in primary and collections:
                content.append({'kind': 'collection_membership', 'placement': 'content', 'source': None, 'target': prod,
                                'anchor': None, 'status': 'needs_input', 'edges': [],
                                'where': 'Shopify admin > Products > (product) > Collections'
                                if self.platform != 'wordpress' else 'WP admin > Products > (product) > Categories',
                                'reason': 'no crawled collection lists this product; add it to its collection'})
        # 6. link rewrites for redirected URLs (D7)
        for entry in redirects or []:
            old, new = entry.get('path'), entry.get('target')
            if not old or not new or entry.get('status') == 'needs_input':
                continue
            for source, targets in graph['edges'].items():
                if _path(old) in targets:
                    content.append({'kind': 'link_rewrite', 'placement': 'content', 'source': source, 'target': new,
                                    'old_target': old, 'anchor': None, 'edges': [],
                                    'reason': 'links a URL that now redirects; link the redirect target directly'})
        blog = 'applicable' if any(page_kind(u) == 'article' for u in nodes) else \
            'not applicable: no /blogs/* article pages were crawled (D4 adds the article routes)'
        orphans_before, depths_before, hist_before = simulate(graph)
        orphans_after, depths_after, hist_after = simulate(graph, placements + content)
        return {'check': CHECK_ID, 'platform': self.platform,
                'orphans_before': len(orphans_before), 'orphans_after': len(orphans_after),
                'orphan_urls_after': orphans_after, 'depth_hist_before': hist_before, 'depth_hist_after': hist_after,
                'product_orphans_after': [u for u in orphans_after if page_kind(u) == 'product'],
                'max_product_depth_after': max((depths_after.get(p, 99) for p in products), default=0),
                'placements': placements, 'content': content, 'blog_to_product': blog,
                'changes': self.code_changes(placements)}

    def _template(self, strategy, edges, reason):
        file, line = self._template_location(strategy)
        return {'strategy': strategy, 'placement': 'template', 'file': file, 'line': line, 'reason': reason,
                'edges': edges, 'links_added': len(edges)}

    def _template_location(self, strategy):
        if not self.root:
            return None, None
        if self.platform == 'wordpress':
            theme = client_source.wordpress_layout(self.root).get('theme')
            return (f'{theme}/inc/section-contracts.php' if theme else None), None
        app = client_source.hydrogen_app_dir(self.root)
        if not app:
            return None, None
        base = app.rsplit('/app', 1)[0]
        where = {'related_products': (f'{app}/routes/product.tsx', 'products(first: 9)'),
                 'product_breadcrumbs': (f'{app}/routes/product.tsx', 'product(handle: $handle)'),
                 'related_collections': (self._collection_layout_file(base), 'export const COLLECTION_MODULE_TYPES')}
        file, needle = where[strategy]
        text = client_source.read_text(self.root, file) or ''
        return file, (text[:text.index(needle)].count('\n') + 1 if needle in text else None)

    def _collection_layout_file(self, base):
        for rel in ('packages/commerce-core/src/collection-layout.ts', f'{base}/app/lib/collection-layout.ts'):
            if (Path(self.root) / rel).is_file():
                return rel
        return f'{base}/app/routes/collection.tsx'

    def _menu_where(self):
        return ('WP admin > Appearance > Menus' if self.platform == 'wordpress'
                else 'Shopify admin > Content > Menus > main-menu')

    def _menu_script_name(self):
        return 'wp-menus.sh' if self.platform == 'wordpress' else 'shopify-menus.mjs'

    # ------------------------------------------------------------------ code change (placement 1)
    def code_changes(self, placements):
        """C1 change for the related-products placement (Hydrogen), when the query still uses products(first: 9)."""
        if self.platform != 'shopify-hydrogen' or not any(p['strategy'] == 'related_products' for p in placements):
            return []
        app = client_source.hydrogen_app_dir(self.root)
        rel = f'{app}/routes/product.tsx'
        text = client_source.read_text(self.root, rel) or ''
        if 'productRecommendations' in text:
            return []
        query = re.search(r'\n([ \t]*)products\(first: 9\) \{\n\s*nodes \{\n\s*\.\.\.ProductCard\n\s*\}\n\s*\}', text)
        loader = re.search(r'relatedProducts: data\.products\.nodes', text)
        if not query or not loader or not snippet_at(text, query.group(0)) or not snippet_at(text, loader.group(0)):
            return []
        indent = query.group(1)
        new_query = (f'\n{indent}recommended: productRecommendations(productHandle: $handle, intent: RELATED) {{\n'
                     f'{indent}  ...ProductCard\n{indent}}}' + query.group(0))
        first = code_change(rule='related_products', repo_root=self.root, file=rel, old_snippet=query.group(0),
                            new_snippet=new_query, op='replace_snippet', requirement='links', severity='major',
                            field='graphql.PRODUCT_QUERY',
                            rationale='Every PDP links the same first products of the store; Storefront '
                                      'productRecommendations(intent: RELATED) gives each product its own related set '
                                      '(products(first: 9) stays as the fallback for the prototype catalog).')
        second = code_change(rule='related_products', repo_root=self.root, file=rel, old_snippet=loader.group(0),
                             new_snippet='relatedProducts: (data.recommended ?? data.products.nodes)',
                             op='replace_snippet', requirement='links', severity='major', field='loader.relatedProducts',
                             depends_on=[first['id']], rationale='The loader reads the recommendations first.')
        return [first, second]

    # ------------------------------------------------------------------ output
    def write(self, out_root, plan):
        out_root = Path(out_root)
        links_dir, migration = out_root / 'internal-links', out_root / 'admin-migration'
        links_dir.mkdir(parents=True, exist_ok=True)
        (migration / 'scripts').mkdir(parents=True, exist_ok=True)
        rows = []
        for p in plan['placements']:
            rows += [{'source': s, 'target': t, 'anchor': None, 'placement': 'template', 'file': p['file'],
                      'line': p['line'], 'keyword': None, 'reason': p['reason'], 'strategy': p['strategy']}
                     for s, t in p['edges']]
        for c in plan['content']:
            rows.append({'source': c.get('source'), 'target': c['target'], 'anchor': c.get('anchor'),
                         'placement': 'content', 'file': None, 'line': None, 'keyword': c.get('anchor'),
                         'reason': c['reason'], 'strategy': c['kind']})
        summary_keys = ('orphans_before', 'orphans_after', 'depth_hist_before', 'depth_hist_after', 'blog_to_product',
                        'max_product_depth_after')
        payload = {'check': CHECK_ID, **{k: plan[k] for k in summary_keys},
                   'template_placements': [{k: v for k, v in p.items() if k != 'edges'} for p in plan['placements']],
                   'links': rows, 'changes': plan['changes']}
        (links_dir / 'plan.json').write_text(json.dumps(payload, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
        entries = [{k: v for k, v in c.items() if k not in ('edges', 'placement')} for c in plan['content']]
        (migration / 'internal-links.json').write_text(json.dumps({'executed': False, 'entries': entries}, indent=2,
                                                                  ensure_ascii=False) + '\n', encoding='utf-8')
        script = migration / 'scripts' / self._menu_script_name()
        script.write_text(menu_script(self.platform), encoding='utf-8')
        lines = ['# Internal-link plan', '', f'Orphans: {plan["orphans_before"]} -> {plan["orphans_after"]}',
                 f'Click depth before: {plan["depth_hist_before"]}', f'Click depth after: {plan["depth_hist_after"]}',
                 '', '## Template placements (code)', '']
        lines += [f'- {p["strategy"]}: {p["links_added"]} links, `{p["file"]}:{p["line"]}` - {p["reason"]}'
                  for p in plan['placements']] or ['None.']
        lines += ['', '## Content placements (admin migration, never applied by the agent)', '']
        lines += [f'- {c["kind"]} -> {c["target"]}: {c["reason"]}' for c in plan['content']] or ['None.']
        lines += ['', f'Blog -> product: {plan["blog_to_product"]}']
        (links_dir / 'summary.md').write_text('\n'.join(lines) + '\n', encoding='utf-8')
        return {'plan': links_dir / 'plan.json', 'summary': links_dir / 'summary.md',
                'migration': migration / 'internal-links.json', 'script': script}


class AnchorBook:
    """Content anchors: primary keyword > secondary > title; one target per anchor, each anchor at most twice."""

    def __init__(self, keyword_plan=None):
        self.plan = keyword_plan or {}
        self.owner, self.uses = {}, {}

    def _keywords(self, url):
        entry = (self.plan.get('pages') or self.plan).get(url) if isinstance(self.plan, dict) else None
        entry = entry if isinstance(entry, dict) else {}
        out = [entry.get('primary_keyword') or entry.get('primary')]
        out += list(entry.get('secondary_keywords') or entry.get('secondary') or [])
        return [k for k in out if isinstance(k, str) and k.strip()]

    def take(self, url, page):
        title = ((page.get('head') or {}).get('title') or {})
        title = title.get('value') if isinstance(title, dict) else title
        fallback = url.rstrip('/').rsplit('/', 1)[-1].replace('-', ' ').title()
        for anchor in self._keywords(url) + [str(title or '').split('·')[0].split('|')[0].strip(), fallback]:
            key = anchor.lower()
            if not anchor or (self.owner.get(key, url) != url) or self.uses.get(key, 0) >= 2:
                continue
            self.owner[key] = url
            self.uses[key] = self.uses.get(key, 0) + 1
            return anchor
        return None


def menu_script(platform):
    if platform == 'wordpress':
        return ('#!/usr/bin/env bash\n# Generated by seo-agents (internal-link plan). The owner runs it; the agent never does.\n'
                '# Usage: bash wp-menus.sh <menu-name>\nset -euo pipefail\nMENU="${1:-primary}"\n'
                'ENTRIES="$(dirname "$0")/../internal-links.json"\n'
                'ITEMS="$(python3 -c \'import json, sys\nfor e in json.load(open(sys.argv[1]))["entries"]:\n'
                '    if e.get("kind") == "menu_item": print(e["add"]["title"] + "\\t" + e["add"]["url"])\' "$ENTRIES")"\n'
                '[ -z "$ITEMS" ] && exit 0\n'
                'while IFS=$\'\\t\' read -r title url; do\n  wp menu item add-custom "$MENU" "$title" "$url"\ndone <<< "$ITEMS"\n')
    return ('// Generated by seo-agents (internal-link plan). The owner runs it; the agent never does.\n'
            '// Usage: SHOPIFY_STORE=x.myshopify.com SHOPIFY_ADMIN_TOKEN=... MENU_ID=gid://shopify/Menu/1 node shopify-menus.mjs\n'
            'import { readFileSync } from "node:fs";\n'
            'const { entries } = JSON.parse(readFileSync(new URL("../internal-links.json", import.meta.url)));\n'
            'const additions = entries.filter((e) => e.kind === "menu_item").map((e) => e.add);\n'
            'const endpoint = `https://${process.env.SHOPIFY_STORE}/admin/api/2026-10/graphql.json`;\n'
            'const headers = { "Content-Type": "application/json", "X-Shopify-Access-Token": process.env.SHOPIFY_ADMIN_TOKEN };\n'
            'const call = async (query, variables) => (await fetch(endpoint, { method: "POST", headers,\n'
            '  body: JSON.stringify({ query, variables }) })).json();\n'
            'const current = await call(`query($id: ID!) { menu(id: $id) { title handle items { title url type } } }`,\n'
            '  { id: process.env.MENU_ID });\n'
            'const menu = current.data.menu;\n'
            'const items = [...menu.items.map(({ title, url, type }) => ({ title, url, type })),\n'
            '  ...additions.map(({ title, url }) => ({ title, url, type: "HTTP" }))];\n'
            'const result = await call(`mutation($id: ID!, $title: String!, $handle: String!, $items: [MenuItemUpdateInput!]!) {\n'
            '  menuUpdate(id: $id, title: $title, handle: $handle, items: $items) { menu { id } userErrors { field message } } }`,\n'
            '  { id: process.env.MENU_ID, title: menu.title, handle: menu.handle, items });\n'
            'console.log(JSON.stringify(result.data?.menuUpdate ?? result.errors));\n')
