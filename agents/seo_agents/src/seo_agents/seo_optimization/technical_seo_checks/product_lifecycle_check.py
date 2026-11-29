"""ProductLifecycleCheck (spec D7, check id 'product_lifecycle'): out-of-stock and discontinued product policy.

Policy, both platforms:
    out of stock (temporary)  200, indexable, availability OutOfStock; never noindex, never redirect
    discontinued (permanent)  301 to the owner's successor, else the product's primary collection / category from the
                              previous run, else the collection that linked it most; otherwise needs_input. Never '/'.
Redirects are store data, so they are admin-migration entries plus an import script the OWNER runs:

    <out>/admin-migration/redirects.json
    <out>/admin-migration/scripts/shopify-url-redirects.mjs   (Admin GraphQL urlRedirectCreate, 2026-10)
    <out>/admin-migration/scripts/wp-redirects.sh             (appends to the agency_redirects_rules option)

The agent never runs either script and makes no network call.

    check(model_pages, previous_pages=None, owner_csv=None, search_console=None, platform='shopify', today=None,
          previous_run_at=None) -> {'entries', 'changes' (C1 admin_migration records), 'findings'}
"""

from __future__ import annotations

import csv
import datetime as _dt
import json
import re
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit

from seo_agents.seo_optimization.technical_seo_checks.c1_records import admin_change

CHECK_ID = 'product_lifecycle'
PRODUCT_URL = re.compile(r'^/products?/([^/:?#]+)/?$')
COLLECTION_URL = re.compile(r'^/(collections|product-category)/[^/:?#]+/?$')


def _path(url):
    return urlsplit(url or '').path or '/'


def _status(page):
    http = page.get('http') or {}
    return http.get('status') or http.get('http_status')


def _robots(page):
    robots = (page.get('head') or {}).get('robots')
    return str((robots.get('value') if isinstance(robots, dict) else robots) or '').lower()


def _out_links(page):
    return [_path(link.get('href') or link.get('served_href') or '') for link in (page.get('links') or {}).get('out') or []]


def _breadcrumb_collection(page):
    """Primary collection of a product page: an explicit field, else the BreadcrumbList item before the product."""
    for key in ('primary_collection', 'breadcrumb_collection'):
        if page.get(key):
            return _path(page[key])
    for block in page.get('structured_data') or []:
        data = block.get('data', block) if isinstance(block, dict) else {}
        if isinstance(data, dict) and data.get('@type') == 'BreadcrumbList':
            items = [i.get('item') for i in data.get('itemListElement') or [] if isinstance(i, dict)]
            for item in reversed(items[:-1]):
                item = item.get('@id') if isinstance(item, dict) else item
                if item and COLLECTION_URL.match(_path(item)):
                    return _path(item)
    return None


def _availability(page):
    for block in page.get('structured_data') or []:
        data = block.get('data', block) if isinstance(block, dict) else {}
        offers = data.get('offers') if isinstance(data, dict) else None
        offers = offers[0] if isinstance(offers, list) and offers else offers
        if isinstance(offers, dict) and offers.get('availability'):
            return str(offers['availability'])
    return None


def read_owner_csv(path):
    """{handle: replaced_by} from context/seo/discontinued.csv (header handle,replaced_by)."""
    try:
        with open(path, encoding='utf-8', newline='') as handle:
            return {row['handle'].strip(): (row.get('replaced_by') or '').strip()
                    for row in csv.DictReader(handle) if (row.get('handle') or '').strip()}
    except (OSError, KeyError):
        return {}


def _successor(value, platform):
    if not value:
        return None
    if value.startswith('/'):
        return value
    return f'/product/{value}/' if platform == 'wordpress' else f'/products/{value}'


def check(model_pages, previous_pages=None, owner_csv=None, search_console=None, platform='shopify', today=None,
          previous_run_at=None):
    today = today or _dt.date.today().isoformat()
    owner = read_owner_csv(owner_csv) if owner_csv else {}
    gsc = {(_path(row.get('page') or row.get('url'))): row for row in search_console or []
           if (row.get('impressions') or 0) > 0}
    previous = {_path(p['url']): p for p in previous_pages or [] if p.get('url')}
    current = {_path(p['url']): p for p in model_pages or [] if p.get('url')}
    inbound = Counter(t for p in model_pages or [] for t in _out_links(p))
    findings, entries, changes = [], [], []
    for url, page in sorted(current.items()):
        match = PRODUCT_URL.match(url)
        if not match:
            continue
        if _status(page) == 200:
            if 'noindex' in _robots(page) and 'outofstock' in (_availability(page) or '').lower():
                findings.append({'check': CHECK_ID, 'rule': 'out_of_stock_noindexed', 'severity': 'high', 'url': url,
                                 'message': 'out-of-stock product is noindex; keep it indexable with OutOfStock'})
            continue
        if _status(page) not in (404, 410):
            continue
        handle = match.group(1)
        before = previous.get(url)
        evidence = [f'{_status(page)} on {today}']
        if before and _status(before) in (200, None):
            evidence.append(f'in previous run {previous_run_at}' if previous_run_at else 'in previous run')
        if inbound.get(url):
            evidence.append(f'{inbound[url]} internal links')
        if url in gsc:
            evidence.append(f'{gsc[url].get("impressions")} Search Console impressions')
        if handle in owner:
            evidence.append('listed in discontinued.csv')
        if len(evidence) == 1:
            continue  # no signal that the URL ever mattered
        target, how = _successor(owner.get(handle), platform), 'owner replaced_by'
        if not target and before:
            target, how = _breadcrumb_collection(before), 'previous breadcrumb collection'
        if not target:
            linking = Counter(_path(p['url']) for p in previous.values()
                              if COLLECTION_URL.match(_path(p['url'])) and url in _out_links(p))
            if linking:
                target, how = linking.most_common(1)[0][0], 'collection that linked it most in the previous run'
        if target in (None, '', '/'):
            target, how = None, 'unknown'
        status = 301 if target else 'needs_input'
        keep = url in gsc
        entry = {'kind': 'url_redirect', 'platform': platform, 'path': url, 'target': target, 'status': status,
                 'resolved_by': how, 'evidence': evidence,
                 'where': ('WP admin > agency redirects (option agency_redirects_rules)' if platform == 'wordpress'
                           else 'Shopify admin > Content > Menus > URL redirects'),
                 'script': 'scripts/wp-redirects.sh' if platform == 'wordpress' else 'scripts/shopify-url-redirects.mjs'}
        if keep:
            entry['recommendation'] = ('the URL still has Search Console impressions: consider keeping it as a 200 '
                                       'with availability Discontinued (custom.discontinued metafield) instead')
        entries.append(entry)
        changes.append(admin_change(
            rule='product_redirect', platform='wordpress' if platform == 'wordpress' else 'shopify',
            resource='url_redirect', handle=handle, field='redirect',
            value={'path': url, 'target': target, 'status': status}, requirement='url',
            severity='major', status='proposed' if target else 'needs_input',
            evidence={'signals': evidence, 'resolved_by': how},
            rationale='Discontinued product URL now 404s although it had links or rankings; a 301 to its collection '
                      'keeps them (never the home page, which Google treats as a soft 404).'))
    return {'check': CHECK_ID, 'entries': entries, 'changes': changes, 'findings': findings}


SHOPIFY_SCRIPT = '''// Generated by seo-agents (product lifecycle). The owner runs it; the agent never does.
// Usage: SHOPIFY_STORE=x.myshopify.com SHOPIFY_ADMIN_TOKEN=... node shopify-url-redirects.mjs
import { readFileSync } from "node:fs";
const entries = JSON.parse(readFileSync(new URL("../redirects.json", import.meta.url), "utf8")).entries
  .filter((e) => e.kind === "url_redirect" && e.platform === "shopify" && e.status === 301);
const mutation = `mutation($r: UrlRedirectInput!) { urlRedirectCreate(urlRedirect: $r) {
  urlRedirect { id path target } userErrors { field message } } }`;
for (const e of entries) {
  const res = await fetch(`https://${process.env.SHOPIFY_STORE}/admin/api/2026-10/graphql.json`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": process.env.SHOPIFY_ADMIN_TOKEN },
    body: JSON.stringify({ query: mutation, variables: { r: { path: e.path, target: e.target } } }),
  });
  const { data, errors } = await res.json();
  console.log(e.path, "->", e.target, JSON.stringify(errors ?? data.urlRedirectCreate.userErrors));
}
'''

WP_SCRIPT = '''#!/usr/bin/env bash
# Generated by seo-agents (product lifecycle). The owner runs it; the agent never does.
# Appends the 301 entries of ../redirects.json to the agency_redirects_rules option the redirects module reads.
# Usage: bash wp-redirects.sh   (run where `wp` reaches the site)
set -euo pipefail
REDIRECTS_JSON="$(cd "$(dirname "$0")/.." && pwd)/redirects.json" wp eval '
$data = json_decode((string) file_get_contents(getenv("REDIRECTS_JSON")), true);
$rules = get_option("agency_redirects_rules", []);
if (!is_array($rules)) { $rules = []; }
foreach (($data["entries"] ?? []) as $e) {
    if (($e["kind"] ?? "") === "url_redirect" && ($e["platform"] ?? "") === "wordpress" && ($e["status"] ?? null) === 301) {
        $rules[] = ["from" => $e["path"], "to" => $e["target"], "status" => 301];
    }
}
update_option("agency_redirects_rules", $rules, false);
echo count($rules) . " rules\\n";
'
'''


def write(out_root, result):
    migration = Path(out_root) / 'admin-migration'
    (migration / 'scripts').mkdir(parents=True, exist_ok=True)
    path = migration / 'redirects.json'
    path.write_text(json.dumps({'executed': False, 'entries': result['entries']}, indent=2) + '\n', encoding='utf-8')
    shopify = migration / 'scripts' / 'shopify-url-redirects.mjs'
    wp = migration / 'scripts' / 'wp-redirects.sh'
    shopify.write_text(SHOPIFY_SCRIPT, encoding='utf-8')
    wp.write_text(WP_SCRIPT, encoding='utf-8')
    return {'redirects': path, 'shopify_script': shopify, 'wp_script': wp}


class ProductLifecycleCheck:
    name = CHECK_ID

    def run(self, model_pages, **kwargs):
        return check(model_pages, **kwargs)
