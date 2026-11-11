# Platform fingerprints

Read this at step 5, before writing `platform` into `site/site-snapshot.json`.

Evidence labels are the PRD's: **[V]** verified on a primary source on 2026-11-11, **[U]** unverified (from memory,
a secondary source or an inference — re-check before relying on it), **[A]** assumption, **[R]** recommendation.
Source IDs resolve in `docs/PRD.md` Appendix A. Most signals below are [U]: they are useful hints, not proof, which
is why one signal alone never gives `high` confidence.

## Where the signals are

The snapshot command records raw signals and decides nothing.

| Field in `site-snapshot.json` | What it holds |
|---|---|
| `signals.globals` | Names of JavaScript globals present on the pages read (for example `Shopify`, `Shopify.theme`, `wc_add_to_cart_params`, `__NEXT_DATA__`) |
| `signals.shopify_theme` | `name`, `schema_name`, `schema_version` when `Shopify.theme` exists |
| `signals.generator` | Content of `<meta name="generator">` |
| `signals.script_hosts`, `signals.stylesheet_hosts` | Hosts that scripts and stylesheets load from |
| `signals.html_classes`, `signals.body_classes` | Class names on `<html>` and `<body>` |
| `signals.shopify_section_count` | Number of elements whose id starts with `shopify-section` |
| `signals.cart_add_form` | A form posting to `/cart/add` exists on a page read |
| `signals.wp_api_link`, `signals.wp_content_assets` | A `https://api.w.org/` link element; count of assets under `/wp-content/` |
| `signals.footer_credit` | Platform named in a "Powered by …" footer line, from a fixed list of names |
| `signals.custom_property_families` | Counts of custom properties in the Dawn-family and WordPress-preset naming patterns |
| `signals.response_headers`, `signals.cookie_names` | A short allow-list of response headers; cookie names only (never values) |
| `custom_properties` | The custom properties themselves, with values |

## Signals by platform

### Shopify

| Signal | Evidence |
|---|---|
| Dawn-family custom properties: `--color-button`, `--color-foreground`, `--font-heading-family`, `--buttons-radius`, colours as comma-separated RGB triplets; older themes use `--color-base-*` | [V][DT-9] |
| Third-party Shopify themes differ, so the absence of these properties does not rule Shopify out | [U] (stated in PRD §13.3 without a source) |
| `/meta.json` and `/products.json` answered on one sample store but are not documented by Shopify. The snapshot does not request them; treat any knowledge of them as a best-effort hint only | [V by observation][DT-10] |
| `Shopify` and `Shopify.theme` globals present | [U] |
| Scripts or stylesheets from `cdn.shopify.com`; a `*.myshopify.com` shop name | [U] |
| Elements with ids starting `shopify-section`; a form posting to `/cart/add`; URL patterns `/collections/…`, `/products/…`, `/policies/…` | [U] |
| Footer line "Powered by Shopify" | [U] |

### WordPress and WooCommerce

| Signal | Evidence |
|---|---|
| Custom properties `--wp--preset--color--*` and `--wp--preset--font-family--*` (WordPress block themes) | [V][DT-11] |
| These show WordPress, not WooCommerce on their own: a WordPress site may sell through another plugin or not at all | [U] |
| `<meta name="generator">` naming WordPress or WooCommerce | [U] |
| Assets under `/wp-content/`; a `https://api.w.org/` link element | [U] |
| Globals `wc_add_to_cart_params`, `woocommerce_params`, `wc_cart_fragments_params`; `woocommerce` in the body classes | [U] |
| URL patterns `/product/…`, `/product-category/…` | [U] |

### Other hosted platforms

All [U]. Record the platform's name in lowercase as the value (`bigcommerce`, `squarespace`, `wix`, `magento`,
`prestashop`, `webflow`, `shopware`, `ecwid`).

| Platform | Signals recorded by the snapshot |
|---|---|
| BigCommerce | `BCData` global |
| Squarespace | `Squarespace` or `Static.SQUARESPACE_CONTEXT` global; generator meta |
| Wix | `wixBiSession` global; generator meta; `x-wix-request-id` response header |
| Magento / Adobe Commerce | `Mage` global |
| PrestaShop | `prestashop` global; generator meta |
| Webflow | `Webflow` global; generator meta |
| Shopware | `Shopware` global |
| Ecwid | `Ecwid` global (a store embedded in another site) |

### Custom and headless storefronts

| Signal | Evidence |
|---|---|
| `__NEXT_DATA__`, `__NUXT__` or `___gatsby` present and no commerce-platform signal | [U] |

A front-end framework says how the pages are built, not what runs the store behind them. Record `custom` only when
no commerce platform signal exists; say in `signals_used` that the back end is not visible from the site.

## Deciding

1. List every signal that points to a platform. Copy each into `signals_used` in plain words, for example
   `"window.Shopify.theme present (schema_name Dawn)"`.
2. Set `confidence`:
   - `high` — two or more independent signals agree and nothing contradicts them (for example a platform global
     **and** that platform's custom-property family or asset host);
   - `medium` — one clear signal, or several signals of the same kind;
   - `low` — only a weak hint such as a footer credit or a URL pattern.
3. If signals conflict (for example WordPress preset properties and a Shopify buy-button script), record the
   platform that serves the cart and product pages, lower the confidence one step, and list the conflicting signal.
4. If nothing points anywhere, write `{ "value": "unknown", "signals_used": [] }`. `unknown` is a correct result.

The platform recorded here is a detection. PRD §9.1 classes the e-commerce platform as discoverable and
**confirmed by the operator**: `business-discovery` shows it at Gate 1.

## What not to conclude

- **The email platform.** PRD §9.1: the email delivery provider is mandatory input and "not reliably
  discoverable". A marketing script on the site (visible in `signals.script_hosts` or `signals.globals`) may be
  mentioned in `analysis-notes.md` as a question for the operator. It is never recorded as the platform.
- **The business model.** Wholesale wording or a trade login are hints for `business-discovery`, which must have
  them confirmed (PRD §9.1). Note them; do not decide.
- **Theme values as brand tokens.** Custom-property values are hints that must agree with computed styles before
  the extractor gives them `high` confidence (PRD §13.3). This skill records them and stops there.
