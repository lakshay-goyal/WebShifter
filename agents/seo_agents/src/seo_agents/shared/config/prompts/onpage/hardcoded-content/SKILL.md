---
name: hardcoded-content
description: Hard-coded merchant data (prices, phones, emails, addresses, store-policy claims, product names, image paths, localhost URLs, long copy) in a Shopify Hydrogen or WordPress client checkout, and an active prototype catalog. Each finding becomes a code change binding the template to an admin field plus an admin_migration entry. Deterministic.
kind: deterministic
order: 21
---
## Checks (`technical_seo_checks.hardcoded_content_check.check_hardcoded`)
Runs on Shopify (Hydrogen) and WordPress clients with a checkout (`repo_root`); skipped otherwise. The source scan,
the harness findings and the prototype catalog are reported once per run, on the page marked `site_items_owner`, as
site changes (requirement `hardcoded`). Every page lists its served values whose exploration edit kind is `literal`
or `prop` in `data.provenance_literals`. Shopify Hydrogen is treated as a CMS family here (local `CMS_FAMILIES`).

| Classifier | Hit | Severity |
| --- | --- | --- |
| price | a currency mark then a number (`₹`, `Rs`, `INR`, `$`, `€`, `£`), outside `money.ts` | major |
| phone | 10-15 digits in a text node, string or `tel:` literal (not SVG path data) | major |
| email | an email or `mailto:` literal (not example.* / .test / .invalid) | major |
| address | a street word plus a 6-digit PIN or a US ZIP | major |
| store-policy claim | taxes, shipping, delivery, returns, refunds, warranty, COD ... in 3+ words | major |
| product name | a crawled product title as a literal | major |
| image path | `src=` / `url(` at a repo raster that is not an icon or agency-owned | major |
| localhost URL | `http(s)://localhost|127.0.0.1|0.0.0.0` | critical |
| long copy | 8+ words in a route, section, pattern, template or part file | minor |
| microcopy | an inline UI string of 4 words or fewer | advice `hardcoded.microcopy` (info): move it to the locale file |

Allowlists: `context/design/editability.json` exceptions with `category: engineering-invariant` (matched on path,
line, sha256), `agency_owned` paths, and the locale / theme string files (`app/locales/*.json`, `app/lib/strings.ts`,
`languages/*.po`, `theme.json` customTemplates titles), which are never scanned. Not scanned: agency showcase routes
(`routes/sections.tsx`, `design-system`, `design-preview`), the prototype catalog code, generated files, WordPress core
and plugins under `wordpress/site/web/`.

Harness: when `context/evidence/editability-report.json` exists (written by `.agents/harness/cli.py
audit-editability`), its `layers.contract.findings[]` inside the scanned files are classified the same way and
tagged `source: harness`; duplicates of the scan are merged by (path, line). The check does not run the harness.

## Fixes
- Shopify Hydrogen: the template reads `rootData?.settings.<key>` (the `agency_storefront_settings/published`
  metaobject); one `insert_snippet` change adds every new key to `SETTINGS_DEFAULTS` (packages/*/src/settings.ts);
  the admin_migration entry is `{platform: shopify, resource: metaobject, type, handle, field, value, where_in_admin}`.
  A phone / email reuses an existing key (`enquiry_phone`). Without `rootData` in the component the code change is
  `needs_input`.
- WordPress: the block opener gets `metadata.bindings.content` from the `agency/site-content` source (a PHP template
  echoes `get_option('agency_<key>')`); one `create_file` change adds `modules/site-content/site-content.php`; the
  entry carries `wp option update agency_<key> '<value>'`.
- Localhost URL: a code-only fix (root-relative path, or `content_url()` / `home_url()` in PHP).
- Prototype catalog active (`x-prototype-catalog` header, `PROTOTYPE_CATALOG=1` without `PRIVATE_STOREFRONT_API_TOKEN`,
  or catalog rasters plus the generated records): one `critical` admin_migration importing every product and its
  images (`major` with `allow_prototype`), then a code change setting `PROTOTYPE_CATALOG=0` in `.env.example`;
  `data.outcome` is `blocked (prototype catalog active)`.
- At most 40 findings per run become change pairs; every finding is listed in `data.findings`.
- Scripts (never run by the agent): `change_proposals/admin_migration_script.py` renders the entries as
  `shopify-import.mjs` (Admin GraphQL, `SHOPIFY_ADMIN_TOKEN` from the env, dry run unless `--apply`) and wp-cli lines.
