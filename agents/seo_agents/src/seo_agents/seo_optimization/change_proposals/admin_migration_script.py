"""Admin migration scripts (spec C3, shared with C5 / C6): the entries of context/seo/admin-migration/<run>.json
(change_record_v2.admin_migration_entry) rendered as files the store owner reviews and runs. The agent never runs them.

    shopify_import_script(entries)   shopify-import.mjs: Admin GraphQL metaobjectUpsert (settings / content fields),
                                     productCreate / productUpdate (product content, catalog imports),
                                     productCreateMedia (images) and urlRedirectCreate (redirects). SHOPIFY_STORE_DOMAIN
                                     and SHOPIFY_ADMIN_TOKEN come from the environment; it is a dry run unless --apply.
    wordpress_commands(entries)      wp-cli lines (wp option update / wp post meta update / wp post update), one per
                                     entry, as a shell script that only echoes unless APPLY=1.

Both are pure: entries in, file text out. Entries of the other platform are ignored.
"""

from __future__ import annotations

import json
import shlex

ADMIN_API_VERSION = '2025-01'

_SHOPIFY_RUNTIME = r"""
const APPLY = process.argv.includes("--apply");
const DOMAIN = process.env.SHOPIFY_STORE_DOMAIN;
const TOKEN = process.env.SHOPIFY_ADMIN_TOKEN;
const API_VERSION = process.env.SHOPIFY_API_VERSION || "__API_VERSION__";
const IMAGE_BASE_URL = (process.env.IMAGE_BASE_URL || "").replace(/\/$/, "");

const METAOBJECT_UPSERT = `mutation($handle: MetaobjectHandleInput!, $metaobject: MetaobjectUpsertInput!) {
  metaobjectUpsert(handle: $handle, metaobject: $metaobject) { metaobject { id handle } userErrors { field message } } }`;
const PRODUCT_BY_HANDLE = `query($handle: String!) { productByIdentifier(identifier: { handle: $handle }) { id } }`;
const PRODUCT_CREATE = `mutation($product: ProductCreateInput!) {
  productCreate(product: $product) { product { id } userErrors { field message } } }`;
const PRODUCT_UPDATE = `mutation($product: ProductUpdateInput!) {
  productUpdate(product: $product) { product { id } userErrors { field message } } }`;
const PRODUCT_CREATE_MEDIA = `mutation($productId: ID!, $media: [CreateMediaInput!]!) {
  productCreateMedia(productId: $productId, media: $media) { media { id } mediaUserErrors { field message } } }`;
const URL_REDIRECT_CREATE = `mutation($urlRedirect: UrlRedirectInput!) {
  urlRedirectCreate(urlRedirect: $urlRedirect) { urlRedirect { id } userErrors { field message } } }`;

async function admin(query, variables) {
  if (!APPLY) {
    console.log("[dry-run]", query.trim().split(/[({\s]/).filter(Boolean)[1] || "query", JSON.stringify(variables).slice(0, 300));
    return {};
  }
  const response = await fetch(`https://${DOMAIN}/admin/api/${API_VERSION}/graphql.json`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": TOKEN },
    body: JSON.stringify({ query, variables }),
  });
  const body = await response.json();
  if (!response.ok || body.errors) throw new Error(JSON.stringify(body.errors || body));
  const result = Object.values(body.data || {})[0] || {};
  const errors = result.userErrors || result.mediaUserErrors || [];
  if (errors.length) throw new Error(JSON.stringify(errors));
  return body.data;
}

const text = (value) => (typeof value === "string" ? value : JSON.stringify(value));

async function upsertMetaobjects() {
  const groups = new Map();
  for (const entry of ENTRIES.filter((e) => e.resource === "metaobject")) {
    const key = `${entry.type}/${entry.handle}`;
    if (!groups.has(key)) groups.set(key, { type: entry.type, handle: entry.handle, fields: [] });
    groups.get(key).fields.push({ key: entry.field, value: text(entry.value) });
  }
  for (const group of groups.values()) {
    await admin(METAOBJECT_UPSERT, {
      handle: { type: group.type, handle: group.handle },
      metaobject: { fields: group.fields },
    });
  }
}

async function productId(handle) {
  if (!APPLY) return null;
  const data = await admin(PRODUCT_BY_HANDLE, { handle });
  return data.productByIdentifier ? data.productByIdentifier.id : null;
}

async function importProduct(product) {
  const fields = {
    handle: product.handle, title: product.title, descriptionHtml: product.descriptionHtml || "",
    productType: product.productType || "", tags: product.tags || [],
  };
  let id = await productId(product.handle);
  if (id) await admin(PRODUCT_UPDATE, { product: { id, ...fields } });
  else {
    const data = await admin(PRODUCT_CREATE, { product: { ...fields, status: "DRAFT" } });
    id = data.productCreate && data.productCreate.product ? data.productCreate.product.id : `(new ${product.handle})`;
  }
  const images = product.images || [];
  if (!images.length) return;
  if (!IMAGE_BASE_URL) {
    console.warn(`skip ${images.length} images of ${product.handle}: set IMAGE_BASE_URL to where they are served`);
    return;
  }
  await admin(PRODUCT_CREATE_MEDIA, {
    productId: id,
    media: images.map((src) => ({ mediaContentType: "IMAGE", originalSource: IMAGE_BASE_URL + src, alt: product.title })),
  });
}

async function updateProducts() {
  for (const entry of ENTRIES.filter((e) => e.resource === "product")) {
    const value = entry.value || {};
    if (Array.isArray(value.products)) {
      for (const product of value.products) await importProduct(product);
      continue;
    }
    const id = APPLY ? await productId(entry.handle) : `(product ${entry.handle})`;
    if (!id) { console.warn(`no product with handle ${entry.handle}`); continue; }
    await admin(PRODUCT_UPDATE, { product: { id, [entry.field]: entry.value } });
  }
}

async function createRedirects() {
  for (const entry of ENTRIES.filter((e) => e.resource === "redirect" || e.resource === "url_redirect")) {
    const value = entry.value || {};
    await admin(URL_REDIRECT_CREATE, { urlRedirect: { path: value.from || entry.handle, target: value.to || text(entry.value) } });
  }
}

function listManual() {
  const known = new Set(["metaobject", "product", "redirect", "url_redirect"]);
  for (const entry of ENTRIES.filter((e) => !known.has(e.resource))) {
    console.log(`manual: ${entry.id} ${entry.resource} ${entry.field} -> ${entry.where_in_admin || "Shopify Admin"}`);
  }
}

if (APPLY && (!DOMAIN || !TOKEN)) {
  console.error("Set SHOPIFY_STORE_DOMAIN and SHOPIFY_ADMIN_TOKEN (never commit the token).");
  process.exit(1);
}
await upsertMetaobjects();
await updateProducts();
await createRedirects();
listManual();
console.log(APPLY ? "applied" : "dry run: nothing was written (pass --apply to write)");
"""


def _platform_entries(entries, platform):
    return [e for e in entries or [] if isinstance(e, dict) and e.get('platform') == platform]


def shopify_import_script(entries):
    """The text of shopify-import.mjs for the Shopify entries (a no-op script when there are none)."""
    rows = [{k: e.get(k) for k in ('id', 'change_id', 'resource', 'type', 'handle', 'field', 'value', 'where_in_admin')
             if e.get(k) is not None} for e in _platform_entries(entries, 'shopify')]
    header = ('#!/usr/bin/env node\n'
              '// Generated by the SEO agent (admin migration). Never run by the agent: review it, then run\n'
              '//   SHOPIFY_STORE_DOMAIN=<shop>.myshopify.com SHOPIFY_ADMIN_TOKEN=<token> node shopify-import.mjs [--apply]\n'
              '// Without --apply it only prints the mutations (dry run). IMAGE_BASE_URL: where catalog images are served.\n'
              f'// {len(rows)} entries.\n\n')
    body = 'const ENTRIES = ' + json.dumps(rows, ensure_ascii=False, indent=2) + ';\n'
    return header + body + _SHOPIFY_RUNTIME.replace('__API_VERSION__', ADMIN_API_VERSION)


def _wp_value(value):
    return value if isinstance(value, str) else json.dumps(value, ensure_ascii=False)


def wordpress_command(entry):
    """One wp-cli command line for an entry (its own `command` when the check wrote one)."""
    if entry.get('command'):
        return entry['command']
    resource, field, value = entry.get('resource'), entry.get('field') or '', _wp_value(entry.get('value'))
    if resource == 'post_meta':
        return f'wp post meta update {shlex.quote(str(entry.get("handle")))} {shlex.quote(field)} {shlex.quote(value)}'
    if resource == 'post':
        return f'wp post update {shlex.quote(str(entry.get("handle")))} --{field}={shlex.quote(value)}'
    if resource == 'term_meta':
        return f'wp term meta update {shlex.quote(str(entry.get("handle")))} {shlex.quote(field)} {shlex.quote(value)}'
    return f'wp option update {shlex.quote(field)} {shlex.quote(value)}'


def wordpress_commands(entries):
    """A shell script of wp-cli lines for the WordPress entries; it echoes them unless APPLY=1."""
    rows = _platform_entries(entries, 'wordpress')
    lines = ['#!/usr/bin/env sh',
             '# Generated by the SEO agent (admin migration). Never run by the agent: review it, then run it where',
             '# wp-cli reaches the site (e.g. inside the WordPress container). Dry run unless APPLY=1.',
             'set -eu', 'run() { if [ "${APPLY:-0}" = "1" ]; then "$@"; else echo "[dry-run] $*"; fi; }', '']
    for entry in rows:
        where = entry.get('where_in_admin')
        lines.append(f'# {entry.get("id")}' + (f' ({where})' if where else ''))
        lines.append('run ' + wordpress_command(entry))
    return '\n'.join(lines) + '\n'
