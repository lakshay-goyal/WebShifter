"""HydrogenPlumbingFixer (spec D4, check id 'hydrogen_plumbing'): the SEO plumbing seo-fix adds to a Hydrogen client
when it is missing. Emits C1 changes only; nothing is written to the client here.

    create_file   app/lib/seo.ts (+ seo.test.ts) and routes sitemap-index, sitemap, robots, page, policy, blog,
                  article (+ sitemap-index.test.ts), from hydrogen_plumbing_templates/; skipped when the file exists
    insert_snippet  app/routes.ts: the 7 route lines before `route("*", ...)`, only those not already registered
    replace_snippet NOINDEX_FOLLOW in meta() of cart, account, account/whatsapp-link, email-automation/checkout, search
    advice        canonical origin (shop.primaryDomain), product/collection seo{} meta, Product / Organization JSON-LD:
                  edits inside large route modules that are left to the fix pass with the spec's snippets
    verified      catch-all 404 (routes/catchall.tsx), handleShopifyRedirects on 404 (root.tsx)

Detection is idempotent: on a client that already has the plumbing the result has no changes. "Already has" is judged
by URL path, not template file name: a sitemap.xml / robots.txt / pages / blogs / policies route registered in routes.ts
(or as a flat-routes file) under any file counts, and canonical / product seo / JSON-LD / redirect advice reads the
route module plus the local modules it imports (getSeoMeta, rel canonical, '@type': 'Product', storefrontRedirect).
lib/seo.ts is only created when a created route or a noindex edit imports it.
"""

from __future__ import annotations

import os
import re
from pathlib import Path

from seo_agents.seo_optimization.technical_seo_checks import client_source
from seo_agents.seo_optimization.technical_seo_checks.c1_records import code_change, create_file_change

CHECK_ID = 'hydrogen_plumbing'
TEMPLATES = Path(__file__).parent / 'hydrogen_plumbing_templates'
ROUTE_LINES = (
    ('sitemap.xml', 'routes/sitemap-index.tsx'),
    ('sitemap/:type/:page', 'routes/sitemap.tsx'),
    ('robots.txt', 'routes/robots.tsx'),
    ('pages/:handle', 'routes/page.tsx'),
    ('blogs/:blogHandle', 'routes/blog.tsx'),
    ('blogs/:blogHandle/:articleHandle', 'routes/article.tsx'),
    ('policies/:handle', 'routes/policy.tsx'),
)
TEMPLATE_FILES = ('lib/seo.ts', 'lib/seo.test.ts', 'routes/sitemap-index.tsx', 'routes/sitemap-index.test.ts',
                  'routes/sitemap.tsx', 'routes/robots.tsx', 'routes/page.tsx', 'routes/policy.tsx', 'routes/blog.tsx',
                  'routes/article.tsx')
NOINDEX_ROUTES = (('cart', 'routes/cart.tsx'), ('account', 'routes/account.tsx'),
                  ('account/whatsapp-link', 'routes/whatsapp-link.tsx'),
                  ('email-automation/checkout', 'routes/email-checkout.tsx'), ('search', 'routes/search.tsx'))
NOINDEX_IMPORT = 'import { NOINDEX_FOLLOW } from "~/lib/seo";\n'
ROUTE_TEST_FILES = {'routes/sitemap-index.test.ts': 'routes/sitemap-index.tsx', 'lib/seo.test.ts': 'lib/seo.ts'}
SEO_HELPER_IMPORT = re.compile(r'from\s+["\']~/lib/seo["\']')
ROUTE_CALL = re.compile(r'route\(\s*["\']([^"\']*)["\']\s*,\s*["\']([^"\']+)["\']')
INDEX_CALL = re.compile(r'index\(\s*["\']([^"\']+)["\']')
LOCAL_IMPORT = re.compile(r'(?:from|import)\s+["\'](~/|\.{1,2}/)([^"\']+)["\']')
SOURCE_SUFFIXES = ('.tsx', '.ts', '.jsx', '.js')
PRODUCT_JSON_LD = re.compile(r'["\']@type["\']\s*:\s*["\']Product["\']|<ProductJsonLd\b|jsonLd\s*:[^\n]*Product')
ORGANIZATION_JSON_LD = re.compile(r'Organization|<WebSiteJsonLd\b|["\']@type["\']\s*:\s*["\']WebSite["\']')
SEO_FIELDS = re.compile(r'\bseo\s*\{[^}]*\b(title|description)\b')
CANONICAL = re.compile(r'''rel\s*[:=]\s*\{?\s*["']canonical["']|\bcanonicalHref\s*\(|\bgetSeoMeta\s*\(''')
REDIRECTS = re.compile(r'handleShopifyRedirects|storefrontRedirect')


def route_key(path):
    """Comparable route path: no slashes at the ends, `[.]` escapes resolved, every param named `:p`."""
    path = path.strip().strip('/').replace('[.]', '.')
    path = re.sub(r'\[([^\]]*)\]', r'\1', path)
    return '/'.join(':p' if seg.startswith((':', '$')) and seg != '$' else ('*' if seg == '$' else seg)
                    for seg in path.split('/') if seg)


def flat_route_path(name):
    """React Router flat-routes file name (without extension) -> URL path: `[sitemap.xml]`, `pages.$handle`, `$`."""
    escaped = {}

    def hold(match):
        escaped[f'\0{len(escaped)}\0'] = match.group(1)
        return f'\0{len(escaped) - 1}\0'
    name = re.sub(r'\[([^\]]*)\]', hold, name)
    segs = []
    for seg in name.split('.'):
        if seg in ('_index', 'route') or (seg.startswith('_') and seg not in escaped):
            continue
        seg = seg.rstrip('_') if not seg.startswith('\0') else seg
        for key, value in escaped.items():
            seg = seg.replace(key, value)
        segs.append(seg)
    return '/'.join(segs)


def template_text(rel):
    return (TEMPLATES / rel).read_text(encoding='utf-8')


class HydrogenPlumbingFixer:
    name = CHECK_ID

    def __init__(self, repo_root):
        self.root = repo_root
        self.app = client_source.hydrogen_app_dir(repo_root)
        self.changes, self.findings = [], []
        self.created = {}

    def plan(self):
        if not self.app:
            return {'check': CHECK_ID, 'applicable': False, 'changes': [], 'findings': []}
        self.routes_text = client_source.read_text(self.root, f'{self.app}/routes.ts') or ''
        self.registered = self.registered_routes()
        missing = self.missing_routes()
        noindex = self.noindex_plan()
        self.create_files(missing, noindex)
        self.route_lines(missing)
        self.noindex_routes(noindex)
        self.advice_and_verification()
        return {'check': CHECK_ID, 'applicable': True, 'app_dir': self.app, 'changes': self.changes,
                'findings': self.findings}

    def _exists(self, rel):
        return (Path(self.root) / self.app / rel).exists()

    def _read(self, rel):
        return client_source.read_text(self.root, f'{self.app}/{rel}')

    # ------------------------------------------------------------------ what the app already routes
    def flat_routes(self):
        return 'flatRoutes(' in self.routes_text

    def registered_routes(self):
        """{route key: app-relative file} from routes.ts route()/index() calls, plus flat-routes file names."""
        out = {route_key(path): file for path, file in ROUTE_CALL.findall(self.routes_text)}
        for file in INDEX_CALL.findall(self.routes_text):
            out.setdefault('', file)
        routes_dir = Path(self.root) / self.app / 'routes'
        if self.flat_routes() and routes_dir.is_dir():
            for path in routes_dir.iterdir():
                if path.suffix in SOURCE_SUFFIXES and '.test.' not in path.name and '.spec.' not in path.name:
                    out.setdefault(route_key(flat_route_path(path.stem)), f'routes/{path.name}')
                elif path.is_dir() and any((path / f'route{x}').exists() for x in SOURCE_SUFFIXES):
                    file = next(f'routes/{path.name}/route{x}' for x in SOURCE_SUFFIXES if (path / f'route{x}').exists())
                    out.setdefault(route_key(flat_route_path(path.name)), file)
        return out

    def route_file(self, path, default=None):
        return self.registered.get(route_key(path), default)

    def missing_routes(self):
        """ROUTE_LINES whose URL path is not routed yet (under any file name) and whose template file is absent."""
        return [(path, file) for path, file in ROUTE_LINES
                if route_key(path) not in self.registered and f'"{file}"' not in self.routes_text
                and not (self.flat_routes() and self._exists(file))]

    def noindex_plan(self):
        """(rel, text) of utility routes (cart, account, search...) that render without a noindex robots meta."""
        out = []
        for path, default in NOINDEX_ROUTES:
            rel = self.route_file(path, default)
            text = self._read(rel)
            if text is None or 'noindex' in text.lower():
                continue
            if re.search(r'import type \{ Route \} from "\./\+types/[^"]+";\n', text):
                out.append((rel, text))
        return out

    # ------------------------------------------------------------------ changes
    def create_files(self, missing, noindex):
        """Template files for the missing routes; lib/seo.ts only when a created route or noindex edit imports it."""
        wanted = {file for _, file in missing}
        wanted |= {test for test, source in ROUTE_TEST_FILES.items() if source in wanted}
        needs_seo = bool(noindex) or any(SEO_HELPER_IMPORT.search(template_text(rel)) for rel in wanted)
        if needs_seo and not self._exists('lib/seo.ts'):
            wanted |= {'lib/seo.ts', 'lib/seo.test.ts'}
        for rel in TEMPLATE_FILES:
            if rel not in wanted or self._exists(rel):
                continue
            seo = self.created.get('lib/seo.ts')
            change = create_file_change(
                rule='hydrogen_plumbing_file', file=f'{self.app}/{rel}', content=template_text(rel),
                requirement='url' if rel.startswith('routes/') else 'other', severity='major',
                depends_on=[seo] if seo and rel != 'lib/seo.ts' else None,
                rationale=f'{rel} is missing: Hydrogen 2026.10 has no sitemap/SEO helpers, so seo-fix adds this tested '
                          'local file (values read from the Storefront API at request time).')
            self.created[rel] = change['id']
            self.changes.append(change)

    def route_lines(self, missing):
        rel = f'{self.app}/routes.ts'
        if not missing:
            return
        catch_all = re.search(r'\n([ \t]*)route\(\s*["\']\*["\'],[^\n]*\n', self.routes_text)
        if not catch_all:
            self._finding('routes.ts has no catch-all route("*", ...) to insert the SEO routes before', rel)
            return
        indent = catch_all.group(1)
        old = catch_all.group(0)
        lines = ''.join(f'{indent}route("{path}", "{file}"),\n' for path, file in missing)
        depends = [self.created[f] for _, f in missing if f in self.created]
        self.changes.append(code_change(
            rule='hydrogen_plumbing_routes', repo_root=self.root, file=rel, old_snippet=old,
            new_snippet='\n' + lines + old.lstrip('\n'), op='insert_snippet', requirement='url', severity='major',
            field='routes', depends_on=depends,
            rationale='No ' + ', '.join(path for path, _ in missing) + ' route: admin pages, articles, policies, '
                      'sitemap and robots are unreachable and Shopify default paths 404.'))

    def noindex_routes(self, noindex):
        seo = self.created.get('lib/seo.ts')
        for route, text in noindex:
            rel = f'{self.app}/{route}'
            route_import = re.search(r'import type \{ Route \} from "\./\+types/[^"]+";\n', text)
            meta = re.search(r'export function meta\([^)]*\)[^{]*\{[^\[]*?return \[', text)
            if meta:
                import_new = NOINDEX_IMPORT + route_import.group(0) if NOINDEX_IMPORT not in text else route_import.group(0)
                first = code_change(rule='hydrogen_noindex_import', repo_root=self.root, file=rel,
                                    old_snippet=route_import.group(0), new_snippet=import_new, op='insert_snippet',
                                    requirement='url', field='import', depends_on=[seo] if seo else None,
                                    rationale='NOINDEX_FOLLOW comes from app/lib/seo.ts.')
                self.changes.append(first)
                self.changes.append(code_change(
                    rule='hydrogen_noindex', repo_root=self.root, file=rel, old_snippet=meta.group(0),
                    new_snippet=meta.group(0) + 'NOINDEX_FOLLOW, ', op='set_attr', requirement='url', severity='major',
                    field='head.robots', depends_on=[first['id']],
                    rationale=f'/{Path(route).stem} is not content but is indexable; noindex, follow keeps it out of '
                              'the index while its links are still followed.'))
            else:
                self.changes.append(code_change(
                    rule='hydrogen_noindex', repo_root=self.root, file=rel, old_snippet=route_import.group(0),
                    new_snippet=NOINDEX_IMPORT + route_import.group(0) +
                    '\nexport function meta() {\n  return [NOINDEX_FOLLOW];\n}\n',
                    op='insert_snippet', requirement='url', severity='major', field='head.robots',
                    depends_on=[seo] if seo else None,
                    rationale=f'/{Path(route).stem} has no meta and is indexable; noindex, follow keeps it out of the index.'))

    # ------------------------------------------------------------------ advice: read the route and what it imports
    def module_texts(self, rel, depth=2):
        """Text of an app module and the local modules it imports (~/ and ./), `depth` levels deep."""
        out, frontier, seen = [], [rel], set()
        for _ in range(depth + 1):
            nxt = []
            for item in frontier:
                if item in seen:
                    continue
                seen.add(item)
                text = self._read(item)
                if text is None:
                    continue
                out.append(text)
                for prefix, target in LOCAL_IMPORT.findall(text):
                    base = target if prefix == '~/' else os.path.normpath(str(Path(item).parent / prefix / target))
                    nxt.extend(c for c in self.module_candidates(base) if c not in seen)
            frontier = nxt
        return '\n'.join(out)

    def module_candidates(self, base):
        """The first existing file for an import specifier (with or without extension, or a folder index)."""
        base = re.sub(r'\.(tsx?|jsx?)$', '', base)
        names = [base + x for x in SOURCE_SUFFIXES] + [f'{base}/index{x}' for x in SOURCE_SUFFIXES]
        return [name for name in names if self._exists(name)][:1]

    def advice_and_verification(self):
        root_rel = f'{self.app}/root.tsx'
        product_rel = self.route_file('products/:handle', 'routes/product.tsx')
        shell = self.module_texts('root.tsx') + '\n' + (self._read('lib/root-layout.ts') or '')
        product = self.module_texts(product_rel)
        server = '\n'.join(client_source.read_text(self.root, str(Path(self.app).parent / name)) or ''
                            for name in ('server.ts', 'server.js', 'app/entry.server.tsx'))
        catchall = self._read(self.route_file('*', 'routes/catchall.tsx')) or ''
        if not CANONICAL.search(shell + '\n' + product):
            self._finding('no rel=canonical: add primaryDomain { url } to ROOT_LAYOUT_QUERY, return canonicalOrigin '
                          'from the root loader and append canonicalHref(origin, location.pathname) in every indexable '
                          'meta()', f'{self.app}/lib/root-layout.ts', severity='major')
        if not SEO_FIELDS.search(product):
            self._finding('product meta ignores product.seo { title description }; add it to PRODUCT_QUERY and read '
                          'it first in meta()', f'{self.app}/{product_rel}', severity='major')
        if not PRODUCT_JSON_LD.search(product):
            self._finding('no Product JSON-LD: add ProductJsonLd (offers omitted for provisional prices, OutOfStock '
                          'from availableForSale) rendered with jsonLdHtml()', f'{self.app}/{product_rel}',
                          severity='major')
        if not ORGANIZATION_JSON_LD.search(shell):
            self._finding('no Organization / WebSite JSON-LD in root Layout (name, logo and SearchAction from shop data)',
                          root_rel)
        self.verified = {'catch_all_404': '404' in catchall,
                         'shopify_redirects_on_404': bool(REDIRECTS.search(shell + '\n' + server))}
        for key, ok in self.verified.items():
            if not ok:
                self._finding(f'{key} missing', root_rel if 'redirect' in key else f'{self.app}/routes/catchall.tsx',
                              severity='major')

    def _finding(self, message, file=None, severity='minor'):
        self.findings.append({'check': CHECK_ID, 'rule': 'hydrogen_plumbing', 'file': file, 'severity': severity,
                              'message': message})


def plan_hydrogen_plumbing(repo_root):
    return HydrogenPlumbingFixer(repo_root).plan()
