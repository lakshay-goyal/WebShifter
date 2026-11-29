"""Hydrogen head binding (spec C6): bind a route's <head> to the Storefront API's admin `seo` data instead of literals.

Hydrogen 2026.10.2 has no `getSeoMeta`, so the binding uses a local helper, `app/lib/seo.ts` (SEO_HELPER_SOURCE):
`seoMeta(seo, fallback, canonical)` -> title, og:title, description, og:description and a canonical link, falling back
to the resource title / description; `canonicalUrl(request)` -> origin + pathname (no query string).

    head_binding_changes(route_file, resource, *, repo_root, ctx=None, query_file=None)
        the `code` changes for one route (resource: product | collection | home), in apply order:
            binding.seo_helper      create_file app/lib/seo.ts (only while the file does not exist)
            binding.head.import     import { seoMeta, canonicalUrl } after the ~/lib/storefront-shop import
            binding.head.query      `seo { title description }` in the resource query (`shop { description }` on home)
            binding.head.canonical  `canonical` in the loader return (product, collection)
            binding.head.loader     `shop` in the home loader return (home)
            binding.head.meta       the meta() export rewritten to seoMeta(...)
        Each edit is cut from the client checkout (an anchor that occurs once); an anchor that is missing or already
        bound is skipped, so a second run on a bound route returns no change. Search pages are C5's (noindex).
    binding_edits(text, resource, query_text=None)
        the same edits as pure (field, file role, old_snippet, new_snippet) tuples on source text (tests, dry runs).

Page-plan rewrites of the admin content itself (product / collection seo.title, seo.description, descriptionHtml) are
admin_migration changes that depend on the `binding.head.meta` change (page_plan_check.admin_content_changes).
"""

from __future__ import annotations

import hashlib
import re
from pathlib import PurePosixPath

from seo_agents.seo_optimization.change_proposals.page_change_proposals import make_change
from seo_agents.seo_optimization.change_proposals.platform_bindings.source_edits import (CONTEXT_LINES, create_file_code,
                                                                                          file_hash, read_source)

RESOURCES = ('product', 'collection', 'home')
SEO_HELPER_REL = 'lib/seo.ts'
SEO_HELPER_SOURCE = '''import type { MetaDescriptor } from "react-router";

type Seo = { title?: string | null; description?: string | null } | null | undefined;

export function canonicalUrl(request: Request) {
  const url = new URL(request.url);
  return url.origin + url.pathname;
}

export function seoMeta(seo: Seo, fallback: { title: string; description?: string | null }, canonical?: string) {
  const title = seo?.title?.trim() || fallback.title;
  const raw = seo?.description?.trim() || fallback.description?.replace(/\\s+/g, " ").trim() || "";
  const description = raw.length > 160 ? raw.slice(0, 157).replace(/\\s+\\S*$/, "") + "…" : raw;
  const tags: MetaDescriptor[] = [{ title }, { property: "og:title", content: title }];
  if (description) tags.push({ name: "description", content: description }, { property: "og:description", content: description });
  if (canonical) tags.push({ tagName: "link", rel: "canonical", href: canonical });
  return tags;
}
'''

META_BODIES = {
    'product': '''export function meta({ loaderData, matches }: Route.MetaArgs) {
  const shopName = getShopNameFromRootMatch(matches[0]);
  const product = loaderData?.product;
  return seoMeta(product?.seo, {
    title: formatPageTitle(product?.title ?? "Product", shopName),
    description: product?.description,
  }, loaderData?.canonical);
}''',
    'collection': '''export function meta({ loaderData, matches }: Route.MetaArgs) {
  const shopName = getShopNameFromRootMatch(matches[0]);
  const collection = loaderData?.collection;
  return seoMeta(collection?.seo, {
    title: formatPageTitle(collection?.title ?? "Collection", shopName),
    description: collection?.description,
  }, loaderData?.canonical);
}''',
    'home': '''export function meta({ loaderData, matches }: Route.MetaArgs) {
  const shopName = getShopNameFromRootMatch(matches[0]);
  return seoMeta(null, { title: shopName, description: loaderData?.shop?.description });
}''',
}
IMPORTS = {'product': 'seoMeta', 'collection': 'seoMeta, canonicalUrl', 'home': 'seoMeta'}
META_EXPORT = re.compile(r'^export function meta\(.*?^\}$', re.M | re.S)
SHOP_IMPORT = re.compile(r'^.*from "~/lib/storefront-shop";$', re.M)
RATIONALE = {
    'binding.seo_helper': 'Hydrogen 2026.10.2 has no getSeoMeta: a local seoMeta() reads the admin seo fields with fallbacks',
    'binding.head.import': 'The route uses the local seoMeta() helper',
    'binding.head.query': 'Fetch the admin SEO fields (seo { title description }) so the head is edited in Shopify admin',
    'binding.head.canonical': 'A canonical link built from the request URL, without the query string',
    'binding.head.loader': 'Return the shop description from the home loader for the meta description',
    'binding.head.meta': 'Replace the fixed, generic head with the admin seo title/description (fallback: resource title/description)',
}


# ---------------------------------------------------------------- pure edits on source text
def unique_block(text, start, end):
    """The whole lines holding text[start:end], widened downwards until they occur once in `text` (None if never)."""
    line_start = text.rfind('\n', 0, start) + 1
    line_end = text.find('\n', end)
    while True:
        block = text[line_start:len(text) if line_end < 0 else line_end]
        if text.count(block) == 1:
            return block
        if line_end < 0:
            return None
        line_end = text.find('\n', line_end + 1)


def insert_after_line(text, pattern, new_lines, *, after=0, extra_indent=''):
    """(old, new) inserting `new_lines` after the first line matching `pattern` (searched from offset `after`), at that
    line's indent plus `extra_indent`; None when the line is missing or not unique enough to cut."""
    found = re.compile(pattern, re.M).search(text, after)
    if not found:
        return None
    old = unique_block(text, found.start(), found.end())
    if old is None:
        return None
    first = text[text.rfind('\n', 0, found.start()) + 1:].split('\n', 1)[0]
    pad = re.match(r'[ \t]*', first).group(0) + extra_indent
    insertion = '\n'.join(pad + line for line in new_lines)
    first_line, _, rest = old.partition('\n')
    return old, first_line + '\n' + insertion + ('\n' + rest if rest else '')


def import_edit(text, resource):
    found = SHOP_IMPORT.search(text)
    if not found or re.search(r'from "~/lib/seo"', text):
        return None
    old = unique_block(text, found.start(), found.end())
    return (old, old + '\n' + f'import {{ {IMPORTS[resource]} }} from "~/lib/seo";') if old else None


def query_edit(text, resource):
    """`seo { title description }` after descriptionHtml (product) / description in collection(handle:) (collection);
    `shop { description }` as the first field of query Home (home)."""
    if resource == 'product':
        if re.search(r'^[ \t]*seo\s*\{', text, re.M):
            return None
        return insert_after_line(text, r'^[ \t]*descriptionHtml[ \t]*$', ['seo { title description }'])
    if resource == 'collection':
        block = re.search(r'collection\(handle:', text)
        if not block or re.search(r'^[ \t]*seo\s*\{', text[block.start():], re.M):
            return None
        return insert_after_line(text, r'^[ \t]*description[ \t]*$', ['seo { title description }'], after=block.start())
    if re.search(r'^[ \t]*shop\s*\{\s*description', text, re.M):
        return None
    return insert_after_line(text, r'^[ \t]*query Home\b.*\{[ \t]*$', ['shop { description }'], extra_indent='  ')


def canonical_edit(text, resource):
    """`canonical` in the loader return: product reuses `productUrl` (already without a query string)."""
    if re.search(r'^[ \t]*(?:canonical|shop: data\?\.shop)\b', text, re.M) or 'canonical: canonicalUrl(' in text:
        return None
    if resource == 'product':
        loader = re.search(r'^export async function loader\(', text, re.M)
        value = 'productUrl' if re.search(r'const productUrl\b', text) else 'canonicalUrl(request)'
        return insert_after_line(text, r'^[ \t]*return \{[ \t]*$', [f'  canonical: {value},'], after=loader.start()) if loader else None
    if resource == 'collection':
        found = re.search(r'return \{ \.\.\.page, ', text)
        if not found:
            return None
        old = unique_block(text, found.start(), found.end())
        return (old, old.replace('return { ...page, ', 'return { ...page, canonical: canonicalUrl(request), ', 1)) if old else None
    loader = re.search(r'^export async function loader\(', text, re.M)
    return insert_after_line(text, r'^[ \t]*return \{[ \t]*$', ['  shop: data?.shop ?? null,'], after=loader.start()) if loader else None


def meta_edit(text, resource):
    found = META_EXPORT.search(text)
    if not found or 'seoMeta(' in found.group(0):
        return None
    return found.group(0), META_BODIES[resource]


def binding_edits(text, resource, query_text=None):
    """[(field, role, old_snippet, new_snippet)] for one route source; role 'route' or 'query' (the collection query
    lives in lib/collection.ts, `query_text`). Edits that do not apply (anchor missing, already bound) are left out."""
    if resource not in RESOURCES:
        return []
    edits = [('binding.head.import', 'route', import_edit(text, resource))]
    if resource == 'collection':
        edits.append(('binding.head.query', 'query', query_edit(query_text, resource) if query_text else None))
    else:
        edits.append(('binding.head.query', 'route', query_edit(text, resource)))
    edits.append(('binding.head.loader' if resource == 'home' else 'binding.head.canonical', 'route',
                  canonical_edit(text, resource)))
    edits.append(('binding.head.meta', 'route', meta_edit(text, resource)))
    return [(field, role, pair[0], pair[1]) for field, role, pair in edits if pair]


# ---------------------------------------------------------------- changes
def app_root_of(route_file):
    """'apps/storefront/app' for 'apps/storefront/app/routes/product.tsx' (the folder holding routes/)."""
    parts = PurePosixPath(route_file).parts
    return str(PurePosixPath(*parts[:parts.index('routes')])) if 'routes' in parts else str(PurePosixPath(route_file).parent)


def code_block(root, rel, text, old, new):
    rows = text.split('\n')
    line = text[:text.find(old)].count('\n') + 1
    return {'file': rel, 'file_sha256': file_hash(root, rel), 'line': line, 'old_snippet': old, 'new_snippet': new,
            'context_before': '\n'.join(rows[max(0, line - 1 - CONTEXT_LINES):line - 1]),
            'context_after': '\n'.join(rows[line - 1 + old.count('\n') + 1:line + old.count('\n') + CONTEXT_LINES])}


def binding_id(rel, field):
    return 'chg_' + hashlib.sha1(f'hydrogen-head|{rel}|{field}'.encode()).hexdigest()[:10]


def content_binding_change(ctx, field, rel, code, *, op, depends_on=()):
    target = {'file': rel, 'kind': 'add' if op == 'create_file' else 'edit', 'scope': 'template', 'verified': True,
              'key': f'file:{rel}|{field}', 'line': code.get('line')}
    return make_change(ctx, 'page_plan', field, code['old_snippet'] or None, code['new_snippet'], op=op, target=target,
                       rationale=RATIONALE[field], impact='high' if field == 'binding.head.meta' else 'medium',
                       confidence=0.85, depends_on=depends_on, change_id_=binding_id(rel, field), requirement='content',
                       applier='code', code=code, extra={'v2_op': op})


def head_binding_changes(route_file, resource, *, repo_root, ctx=None, query_file=None):
    """The code changes binding one Hydrogen route's head to admin SEO data (see the module docstring). [] when the
    route cannot be read, the resource is unknown, or the route is already bound."""
    text = read_source(repo_root, route_file)
    if text is None or resource not in RESOURCES:
        return []
    text = text.replace('\r\n', '\n')
    app = app_root_of(route_file)
    query_rel = query_file or f'{app}/lib/collection.ts'
    query_text = read_source(repo_root, query_rel) if resource == 'collection' else None
    query_text = query_text.replace('\r\n', '\n') if query_text else None
    edits = binding_edits(text, resource, query_text)
    if not edits:
        return []
    changes, depends = [], []
    helper = f'{app}/{SEO_HELPER_REL}'
    if read_source(repo_root, helper) is None:
        helper_change = content_binding_change(ctx, 'binding.seo_helper', helper,
                                               create_file_code(repo_root, helper, SEO_HELPER_SOURCE), op='create_file')
        changes.append(helper_change)
        depends = [helper_change['id']]
    for field, role, old, new in edits:
        rel, source = (query_rel, query_text) if role == 'query' else (route_file, text)
        op = 'replace_snippet' if field == 'binding.head.meta' else 'insert_snippet'
        changes.append(content_binding_change(ctx, field, rel, code_block(repo_root, rel, source, old, new), op=op,
                                              depends_on=depends))
    return changes


def meta_binding_id(changes):
    """The id of the binding.head.meta change (admin content changes depend on it), or None."""
    return next((c['id'] for c in changes if c.get('field') == 'binding.head.meta'), None)
