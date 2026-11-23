# Architecture overview

The current commerce-first Bun workspaces and Shopify-to-WordPress ownership
mapping are documented in [Shopify parity](shopify-parity.md). Root
`bun run dev` starts the native application stack and watches service changes.

## One repository, many possible installations

The repository is a catalogue plus a composition engine. It does not deploy every
block to every client.

```mermaid
flowchart TB
    CAT[Catalogue: modules/*] --> CLI[bun run agency]
    BASE[agency.config.json] --> CLI
    CLIENT[config/clients/acme.json] --> CLI

    CLI --> RESOLVE[Resolve includes, excludes, presets, settings]
    RESOLVE --> GEN[Generated loader + config + manifest]
    GEN --> WP[Bedrock WordPress application]
    GEN --> MU[mu-plugins/agency/modules/*]
    WP --> DB[(Client database)]
    WP --> THEME[agency-block-theme]

    CLI --> SCAFFOLD[Standalone client repository]
    SCAFFOLD --> WP2[Only the selected blocks]
```

## Block lifecycle

```mermaid
sequenceDiagram
    participant Dev as Developer
    participant CLI as agency CLI
    participant FS as wordpress/site
    participant WP as WordPress

    Dev->>CLI: sync --config client.json
    CLI->>CLI: load manifests, resolve requires/conflicts
    CLI->>CLI: defaults -> preset -> parent -> client -> env
    CLI->>FS: write agency/config.php, manifest.php, helpers.php
    CLI->>FS: copy selected block files
    CLI->>FS: write agency-loader.php
    WP->>FS: load agency-loader.php (mu-plugin)
    WP->>WP: define helpers
    WP->>WP: require each selected block entry
    WP->>WP: do_action('agency_blocks_loaded')
```

Blocks load as must-use plugins. They are always on and survive theme changes.
Because activation hooks do not fire, blocks must create options lazily and
register runtime behaviour on `init` or later.

## Runtime layers

| Layer | Location | Responsibility |
| --- | --- | --- |
| Configuration | `agency.config.json`, client configs | Which blocks, which presets, which values |
| Composition | `bin/agency.mjs` | Validation, resolution, code generation, scaffolding |
| Service blocks | `modules/*` | Durable business/platform behaviour |
| Theme | `wordpress/themes/agency-block-theme` | Presentation, templates, patterns, tokens |
| WordPress application | `wordpress/site` | Bedrock, Composer dependencies, environment |
| Infrastructure | `infrastructure` | Docker, WP-CLI bootstrap, content seed, backups |
| Design tokens | `packages/design-tokens` | Canonical visual values, generated outputs |

## Why must-use blocks

- A theme switch cannot remove business behaviour.
- A client cannot accidentally deactivate a required integration.
- The generated manifest is the source of truth for what is running.
- Platform rules (security headers, maintenance, redirects) are applied early.

The trade-off is that blocks are not independently activatable in wp-admin. That
is intentional for agency platform code; use a normal plugin block type if a
client must control activation.

## Composition resolution

1. Start with the parent `modules` list.
2. Apply parent `include` / `exclude`.
3. Apply client `modules` / `include` / `exclude`.
4. Add every `always` block (`core`).
5. Transitively add `requires`.
6. Reject `conflicts`.
7. For each block: defaults, then preset, then parent settings, then client
   settings, then validate type/enum/range.
8. Copy only `mu-plugin` and `plugin` blocks into the site.
9. `config` blocks contribute settings/docs only.
10. Print WordPress.org plugin and Composer dependencies.

Unknown settings and type mismatches are hard errors. This catches client-config
typos before deployment.

## REST surface

All routes use the `agency/v1` namespace:

| Route | Method | Permission |
| --- | --- | --- |
| `/health` | GET | public, non-sensitive |
| `/modules` | GET | `manage_options`, disabled by default |
| `/diagnostics` | GET | `manage_options` |
| `/forms/{form}` | POST | REST nonce or signed form token |
| `/webhooks/test` | POST | `manage_options` |
| `/ai/*` | GET/POST | `edit_posts` by default |
| `/mcp` | GET | `manage_options` |
| `/menus`, `/blocks` | GET | public content, CORS allowlist |
| `/products`, `/products/{id}`, `/products/filters` | GET | public, non-mutating catalogue data |
| `/cart/*` | GET/POST/PATCH/DELETE | REST nonce + rate limit |
| `/wishlist/*` | GET/POST/DELETE | wishlist enabled + REST nonce |
| `/auth/nonce` | GET | public; nonce for the current cookie |
| `/auth/login`, `/auth/register`, `/auth/lost-password` | POST | REST nonce + service rate limit |
| `/account/*`, `/checkout/*` | GET/POST | signed-in customer or configured guest policy |

## Front-end rendering

The default is native WordPress block rendering. The `headless` block is
opt-in and adds CORS, menu/block endpoints, preview links, cache tags and
signed revalidation. It does not turn the default template into a Next.js app.

WooCommerce checkout remains native by default. The `woocommerce` block changes
store policy and compatibility, not the checkout architecture. The `commerce`
block is the reusable domain layer (catalogue, cart, wishlist, auth, checkout
state, orders) and maps live store data onto the section components; it does not
replace WooCommerce's checkout handler or order storage.

## Data ownership

- WordPress owns content, users, options and form submissions.
- WooCommerce owns products, orders, customers and stock, accessed through CRUD
  APIs (HPOS-compatible).
- External systems receive events through `crm-webhooks`; they are not the source
  of truth for catalogue or orders.
- AI/MCP exposes typed, permissioned abilities; it never gets raw SQL or secrets.

## Deliberate non-goals

- No page-builder dependency.
- No universal plugin bundle installed on every client.
- No shared database or Multisite tenancy for unrelated clients.
- No headless frontend by default.
- No secrets in composition JSON.
