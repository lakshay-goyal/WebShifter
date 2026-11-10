# WordPress Service Blocks — agency boilerplate

A modular WordPress boilerplate where **every service is a block**. A block is a
self-contained directory with a manifest, settings, PHP behaviour and docs. The
CLI composes a client install from only the blocks that client needs, writes the
loader and configuration, and can scaffold a standalone client repository.

This is deliberately not a "kitchen sink" WordPress install. The repository
contains the full catalogue, but a client site contains only the selected blocks.

```text
modules/<id>/module.json      what the block is, what it needs, what you can tune
modules/<id>/<id>.php         the block's behaviour
modules/<id>/README.md        operator documentation

agency.config.json            the composition for this project
config/clients/*.json         example per-client compositions
bin/agency.mjs                list / plan / sync / scaffold / enable / disable / wp
wordpress/site                Composer-managed Bedrock application
wordpress/themes              custom block theme + patterns
infrastructure                Docker, WP-CLI bootstrap, content seed, backups
packages/design-tokens        canonical tokens -> CSS, theme.json, React, Native
modules/components            theme-agnostic UI component package (45 primitives + blocks)
```

## UI components

`modules/components` is a reusable, theme-agnostic component package ported from
the agency design system. It ships 45 primitives (button, card, price, product
card, form controls, navigation, feedback, overlays and more) as:

- a PHP API: `agency_component('button', ['variant' => 'sale', 'label' => 'Buy']);`
- one dynamic Gutenberg block per component (`agency-ui/button`, ...)
- scoped plain CSS driven by `--agency-ui-*` variables, with theme, density,
  radius and dark presets.

It is enabled in the baseline, so every service block can call the helper. A
client can change personality without editing components:

```json
{
  "presets": { "components": "editorial" },
  "settings": {
    "components": { "density": "compact", "accent_color": "#0f766e" }
  }
}
```

Read [the package README](modules/components/README.md) and the
[full component catalogue](modules/components/docs/COMPONENT-CATALOG.md).

## Why blocks

| Problem with a normal boilerplate | How blocks solve it |
| --- | --- |
| Every client carries every plugin and every feature | A client config selects only the required blocks |
| Settings are scattered across wp-admin and code | Each block declares typed settings in `module.json` |
| Turning a feature off means editing PHP | `bun run agency disable <id>` changes composition, not code |
| Client projects drift from the agency baseline | `scaffold` copies the baseline plus the chosen blocks |
| Agency code and business logic end up in the theme | Durable behaviour lives in must-use blocks |
| A developer must read the whole repo to understand a site | `plan` prints the blocks, settings, presets and dependencies |

## Quick start

Prerequisites: Docker Desktop, Node 22+, Bun, and (for the full local stack)
nothing else — PHP, Composer, WP-CLI and MariaDB run in containers.

```bash
bun install                       # optional: JS workspace packages
bun run blocks:plan               # inspect the baseline composition
bun run agency list               # see every available block
bun run agency setup              # Docker + Composer + WP-CLI bootstrap
```

The setup script is idempotent. It builds the PHP image, installs Composer
dependencies, starts WordPress and MariaDB, installs the theme, applies plugin
dependencies declared by the selected blocks, and seeds the baseline pages with
WP-CLI.

| Service | URL |
| --- | --- |
| Site | http://localhost:8080 |
| Admin | http://localhost:8080/wp/wp-admin |
| REST health | http://localhost:8080/wp-json/agency/v1/health |
| Mailpit (email testing) | http://localhost:8025 |

Default local admin: `agencyadmin` / `local-development-password`. Change it in
`wordpress/site/.env` or via `WP_ADMIN_*` environment variables before the first
run.

## Choose blocks for a client

Create a client config that extends the baseline:

```json
{
  "name": "acme-store",
  "extends": "../../agency.config.json",
  "include": ["woocommerce", "crm-webhooks", "cdn", "privacy"],
  "exclude": ["comments", "maintenance"],
  "presets": { "security": "strict" },
  "settings": {
    "woocommerce": {
      "currency": "GBP",
      "checkout_company_field": "required"
    },
    "crm-webhooks": {
      "endpoints": [
        {
          "url": "https://hooks.acme.test/orders",
          "secret": "replace-me",
          "events": ["order.created", "order.status_changed"]
        }
      ]
    }
  }
}
```

Then:

```bash
bun run agency plan --config config/clients/acme-store.json
bun run agency sync --config config/clients/acme-store.json
bun run agency setup
```

Or toggle one block without editing JSON:

```bash
bun run agency enable woocommerce --config config/clients/acme-store.json
bun run agency disable comments --config config/clients/acme-store.json
```

## Make a standalone client repository

```bash
bun run agency scaffold \
  --config config/clients/acme-store.json \
  --out ../clients/acme-store
```

The new directory contains the WordPress application, theme, infrastructure,
docs, selected blocks only, a resolved `agency.config.json`, and a `CLIENT.md`.
It does not contain unrelated blocks, the research report, generated secrets or
the agency's example configs.

## Tune settings

```bash
bun run agency list
bun run agency show security
bun run agency show woocommerce
bun run agency plan --config config/clients/example-store.json
```

Every setting has a type, default, label, description, and optional enum,
minimum, maximum, `sensitive` flag and environment-variable mapping. Resolution
order is:

1. manifest default
2. selected preset
3. parent config `settings`
4. client config `settings`
5. environment override read through `agency_setting()` (e.g. `AGENCY_CDN_API_TOKEN`)

Secrets belong in `.env` / the host's secret manager, never in `agency.config.json`.

## Block catalogue

| Block | Name | Category | Type | What it owns |
| --- | --- | --- | --- | --- |
| `accessibility` | Accessibility Baseline | design | mu-plugin | Adds a skip link, visible focus styles, reduced-motion and touch-target CSS, language attributes and optional external-link indicators. |
| `admin-ux` | Admin UX | operations | mu-plugin | Client-branded wp-admin polish: dashboard cleanup, login styling, footer text, menu order, update-nag suppression and admin color scheme. |
| `ai-abilities` | AI Abilities | ai | mu-plugin | Typed, permissioned site/content/search abilities for the WordPress Abilities API, with a guarded REST fallback for older WordPress versions. |
| `analytics` | Analytics | marketing | mu-plugin | Consent-aware GA4, Google Tag Manager, Plausible or custom analytics injection with a small window.agencyTrack() event helper. |
| `backups` | Backups Policy | operations | config | Configuration-only backup policy consumed by `infrastructure/scripts/backup.sh`, the deployment runbook and external schedulers. |
| `blocks` | Agency Gutenberg Blocks | design | mu-plugin | Three build-free dynamic Gutenberg blocks (hero, feature grid, CTA) registered from `block.json` with server-side rendering. |
| `cdn` | CDN & Cache Purging | performance | mu-plugin | Edge cache integration: Cloudflare/Fastly/custom purges on content changes, response headers and a preview cache-bypass cookie. |
| `comments` | Comment Policy | content | mu-plugin | Controls comment windows, pingbacks, author website fields, existing comment visibility and the comments admin menu. |
| `commerce` | Commerce Services | commerce | mu-plugin | Reusable WooCommerce domain layer: catalogue queries and filters, cart/coupon mutation, wishlist, auth, checkout state, orders and section adapters. |
| `components` | Agency UI Components | design | mu-plugin | Theme-agnostic token-driven primitives and 14 e-commerce sections as PHP renderers, dynamic blocks and scoped CSS. |
| `consent` | Consent Banner | marketing | mu-plugin | Accessible cookie consent banner with category preferences, a cookie/localStorage store, a `window.agencyConsent` API and category script deferral. |
| `core` | Agency Core | foundation | mu-plugin | Runtime helpers, health endpoint and the read-only block inspector. Always enabled. |
| `crm-webhooks` | CRM Webhooks | integration | mu-plugin | Outbound JSON webhooks for orders, users, forms and published content, with HMAC signatures, retries and a private delivery log. |
| `diagnostics` | Diagnostics | operations | mu-plugin | Read-only Tools diagnostics, a capability-gated REST report, debug.log tailing and Site Health tests. |
| `email` | Email Delivery | operations | mu-plugin | SMTP configuration, sender filters, suppression, return-path handling and a capped metadata log. |
| `forms` | Forms | marketing | mu-plugin | Accessible forms with REST and no-JS paths, nonce/signed-token protection, rate limiting, honeypot and private submission storage. |
| `headless` | Headless Delivery | integration | mu-plugin | CORS, menu/block delivery, preview links, cache tags and signed revalidation for Next.js, Expo and other decoupled front ends. |
| `maintenance` | Maintenance Mode | operations | mu-plugin | Branded maintenance response with admin, IP allowlist, bypass-cookie and feed exemptions plus optional expiry. |
| `mcp` | MCP Integration | ai | mu-plugin | Defensive integration with the official WordPress MCP Adapter: discovery, status, allowlisting and auth guards. |
| `media` | Media Pipeline | content | mu-plugin | Image quality, large-image scaling, generated sizes, custom sizes, alt-text advisories and opt-in WebP output. |
| `multilingual` | Multilingual Helpers | content | mu-plugin | Lightweight locale routing, hreflang output, a language switcher and optional browser-language redirect. Not a translation engine. |
| `performance` | Front-End Performance | performance | mu-plugin | Trims emoji/embed scripts, asset version queries, dashicons, jQuery Migrate, heartbeat and optional Woo block CSS. |
| `privacy` | Privacy & Retention | operations | mu-plugin | Gravatar opt-out, order personal-data anonymisation, form retention, comment IP scrubbing and privacy exporter/eraser integration. |
| `redirects` | Redirects and 404 Log | operations | mu-plugin | Config-driven redirects, optional 404 forwarding, a capped 404 log and a Tools screen for promoting missed paths. |
| `search` | Search | content | mu-plugin | Weighted title/excerpt/content relevance, post-type limits, exclusions and optional admin search improvements. |
| `security` | Security Hardening | security | mu-plugin | XML-RPC, version disclosure, user enumeration, login brute force, security headers and optional HTTPS enforcement. |
| `seo` | SEO Essentials | marketing | mu-plugin | Metadata, canonical URLs, robots, Open Graph, Twitter cards, JSON-LD and robots.txt additions with SEO-plugin deferral. |
| `woocommerce` | WooCommerce Storefront | commerce | mu-plugin | HPOS compatibility, checkout fields, cart fragments, currency/country defaults, COD and shipping-threshold policy. |

Run `bun run agency show <id>` for the exact settings and presets of any block.
The longer catalogue is in [docs/reference/module-catalog.md](docs/reference/module-catalog.md).

## WordPress CLI

The local stack exposes a wrapper and a passthrough:

```bash
./infrastructure/scripts/wp plugin list
./infrastructure/scripts/wp post list --post_type=page
./infrastructure/scripts/wp option get siteurl
bun run agency wp wc product list --user=1
```

The setup pipeline itself is WP-CLI driven:

```text
infrastructure/scripts/setup-wordpress.sh
├── bun run blocks:sync                 generate the selected loader
├── docker compose build                PHP 8.3 + Apache + WP-CLI
├── composer install                    Bedrock / WordPress core
├── wp core install                     database + admin user
├── wp theme activate                   agency-block-theme
├── wp option update                    site policy
├── install-plugins.sh                  WordPress.org dependencies from blocks
└── seed-content.sh                     pages, front page, navigation, demo content
```

## How generation works

`bun run agency sync` reads the resolved composition and writes:

```text
wordpress/site/web/app/mu-plugins/
├── agency-loader.php                   always-on loader
└── agency/
    ├── helpers.php                     agency_config(), agency_log(), ...
    ├── config.php                      resolved settings per block
    ├── manifest.php                    enabled blocks + versions
    ├── README.md                       generated inventory
    └── modules/<id>/...                copies of the selected blocks
```

The loader is a must-use plugin, so selected service blocks are always on and
survive theme changes. Regeneration is deterministic; never edit generated files.

## Theme and design tokens

`wordpress/themes/agency-block-theme` is a block theme with `theme.json` v3,
templates, parts, nine patterns and a neutral token-driven visual system. The
home page mirrors the Shopify storefront composition — header search, full-bleed
visual hero, four-card work grid and three-card service grid — while the content
and page logic stay WordPress-native.

`packages/design-tokens` is the canonical token source:

```bash
bun packages/design-tokens/bin/generate.mjs \
  --client packages/design-tokens/clients/example-brand.json \
  --out packages/design-tokens/generated/example-brand

# opt-in merge into theme.json (review the diff first)
bun packages/design-tokens/bin/apply-theme.mjs --dry-run
```

## Documentation

- [WordPress Obsidian vault](wordpress-vault/README.md) — repo-mapped context, all service contracts, official-source evidence, task routing and maintenance tools
- [Getting started](docs/getting-started.md)
- [Architecture](docs/architecture/overview.md)
- [Module contract](docs/architecture/module-contract.md)
- [Client delivery runbook](docs/runbooks/client-delivery.md)
- [Deployment runbook](docs/runbooks/deployment.md)
- [Security baseline](docs/security.md)
- [Module catalogue](docs/reference/module-catalog.md)
- [Plugin and service stack](docs/reference/plugin-stack.md)

## Deliberate defaults

- Native WordPress rendering and native WooCommerce checkout by default.
- Headless is a selected block (`headless`), not the default architecture.
- Business behaviour lives in plugins/mu-plugins, not the theme.
- Every REST route has a real permission callback.
- Secrets are environment variables, never committed settings.
- WordPress core and third-party code are Composer/WordPress.org dependencies,
  not copied into the repository.
- Each unrelated client should get its own repository, database and secrets.
