# Shopify agency starter

New to this repository? Open **[START_HERE.md](START_HERE.md)** for the folder map, agent-to-runtime walkthrough, feature entry points and naming guide. Use `bun run code:find email` to locate code by purpose.

A Bun + Turborepo monorepo for Shopify agency work. It contains a Hydrogen
storefront, an embedded admin app with extensions and Functions, an Expo mobile
storefront, shared commerce/design/AI/UCP packages, and a local agent service.

## Engineering knowledge vault

Open `shopify-vault/` as a vault in Obsidian, or start at the
[vault home](shopify-vault/00-Start/Home.md) and
[task router](shopify-vault/00-Start/Task%20Router.md). It includes repo-specific
architecture, service guides, extension activation, UI consistency, implementation
playbooks, dated official sources, and an agent maintenance schema. The
[coverage note](shopify-vault/00-Start/Coverage%20and%20Freshness.md) explains review
depth and freshness; live schemas must still be checked before API changes.

```bash
python3 shopify-vault/tools/wiki.py search "cart identity"
python3 shopify-vault/tools/wiki.py lint --strict
python3 shopify-vault/tools/wiki.py repo-audit
```

> Built from `setups.md`. Steps that need a real Shopify organization, store,
> payment account, or device signing credentials are marked manual below. They
> cannot be completed by a terminal scaffold.

## Layout

```text
apps/
  storefront/          Hydrogen 2026.10 React Router storefront (Oxygen-compatible)
  admin/               Embedded Shopify app (React Router, App Bridge, Prisma)
    extensions/        14 official extension scaffolds (see table below)
  mobile/              Expo / React Native storefront with Checkout Kit
  agent-service/       Local AI integration shell (health endpoint only)
packages/
  components/          Reusable shadcn-style React UI package (45 primitives, layouts, patterns)
  commerce/            Framework-free Storefront GraphQL client + operations
  commerce-core/       Framework-free e-commerce rules: money, variants, cart, checkout, auth, SEO
  design-tokens/       Shared brand tokens
  ai/                  AI dependency and commerce tool policy
  ucp/                 UCP discovery helper
  checkout-kit-protocol/ Local shim for a missing Checkout Kit 4.0.0 dependency
examples/web-components/ Embeddable storefront web component example
scripts/               Live catalog/cart smoke check
docs/                  Activation and verification records
.agents/               Delivery workflow and task template
.github/workflows/     CI validation
```

## Prerequisites

- Node 24 (`nvm use` reads `.nvmrc`)
- Bun 1.3.14 (pinned in `packageManager`)
- Shopify CLI (`shopify version`)
- Optional: Xcode + iOS simulator, Android Studio + SDK/emulator for native builds

## Install

```bash
bun install
cp apps/storefront/.env.example apps/storefront/.env
cp apps/admin/.env.example apps/admin/.env
cp apps/mobile/.env.example apps/mobile/.env
```

Fill in only public Storefront values for the mobile app. Keep Admin tokens,
private Storefront tokens, `SESSION_SECRET`, and model credentials server-side.

## Commands

```bash
bun run dev            # turbo run dev --parallel
bun run typecheck
bun run test
bun run build
bun run check:design-system   # token parity with the sibling design_system repo

bun run --cwd apps/storefront dev
bun run --cwd apps/mobile dev
bun run --cwd apps/admin dev
bun run --cwd apps/agent-service dev
```

The shared UI package has its own checks:

```bash
bun run --cwd packages/components typecheck
bun run --cwd packages/components test:render
```

With the storefront running, open `/design-system` for the internal component,
layout and pattern gallery. It includes a live theme/density switcher and is
marked `noindex`. Open `/sections` for a live gallery of the reusable storefront
sections (hero, product grid, PDP layout, filters, footer, reviews, newsletter
and more) built from the connected catalog.

Shared commerce rules live in `@agency/commerce-core` and the storefront adapters
in `apps/storefront/app/lib` (`checkout.ts`, `auth.ts`, `money.ts`,
`recently-viewed.ts`). See
[`apps/storefront/app/components/sections/README.md`](apps/storefront/app/components/sections/README.md).

Admin extension bundle validation:

```bash
cd apps/admin
bunx shopify app build --skip-dependencies-installation
```

The `--skip-dependencies-installation` flag is required because dependencies are
owned by the root Bun workspace. Without it the CLI tries to install inside
`apps/admin` and conflicts with the root workspace links.

## Services and activation status

| Service | Scaffold | Automated checks | Manual activation still required |
|---|---|---|---|
| Hydrogen storefront | `apps/storefront` (2026.10.2) | typecheck, build | `shopify hydrogen link`, `env pull`, Oxygen deploy |
| Embedded admin app | `apps/admin` | typecheck, build, `shopify app build` | Create/link a real app, install on a store, set scopes, production DB |
| Admin UI extension | `merchant-tools` | bundle build | Target placement is generated; confirm on a product page |
| Checkout UI extension | `checkout-tools` | bundle build | Plus store, checkout editor placement |
| Customer account UI | `account-tools` | bundle build | Account editor placement |
| POS UI extension | `pos-tools` | bundle build | POS device placement and testing |
| Discount Function | `discount-rules` | 8 tests, wasm build | Create/activate an automatic discount |
| Delivery customization | `delivery-rules` | 1 test, wasm build | Create/activate a delivery customization |
| Payment customization | `payment-rules` | 1 test, wasm build | Activate payment customization rules |
| Cart/checkout validation | `cart-validation` | 2 tests, wasm build | Activate the validation |
| Flow trigger/action | `workflow-event`, `workflow-action` | bundle build | Plus store, enable a workflow, implement action endpoint |
| Post-purchase UI | `post-purchase` | bundle build | Eligibility review and placement |
| Web pixel | `analytics-pixel` | bundle build | Request pixel scopes, create pixel, verify consent |
| Sidekick data/actions | `sidekick-data`, `sidekick-actions` | bundle build | Implement data tools/action UI and test authenticated requests |
| Webhooks | app uninstall, scopes update, product update, compliance | typecheck | Real delivery, duplicate, retry, and cleanup tests |
| Metafields/metaobjects | none (admin data) | — | Create definitions in Shopify Admin or GraphQL |
| Mobile | `apps/mobile` | typecheck | Development build, store OAuth, device tests, EAS signing |
| AI service | `apps/agent-service`, `packages/ai` | typecheck | Model provider, tools, auth, streaming UI, hosting |
| UCP | `packages/ucp` | typecheck, live smoke script | Agent profile, capability negotiation, authenticated tools |
| Embedded web components | `examples/web-components` | static example | Store domain and product/collection templates |
| CI | `.github/workflows/validate.yml` | — | Push to GitHub; add store build variables |
| Developer MCP | `.mcp.json` | — | Restart editor and confirm the server connects |

## Environments

`apps/storefront/.env.example` documents `PUBLIC_STORE_DOMAIN`,
`PRIVATE_STOREFRONT_API_TOKEN`, customer-account values, and `SESSION_SECRET`.
`apps/admin/.env.example` documents the app URL, API credentials, scopes, and
Prisma database. `apps/mobile/.env.example` contains only public values.

Create `SESSION_SECRET` with:

```bash
openssl rand -hex 32
```

## Storefront smoke check

```bash
export SHOPIFY_STORE='your-store.myshopify.com'
export SHOPIFY_API_VERSION='2026-10'
read -r -s 'SHOPIFY_STOREFRONT_PUBLIC_TOKEN?Paste the PUBLIC Storefront token: '
printf '\n'
export SHOPIFY_STOREFRONT_PUBLIC_TOKEN
bun scripts/storefront-smoke.ts
unset SHOPIFY_STOREFRONT_PUBLIC_TOKEN
```

This creates an unpaid cart through the public Storefront API. It does not place
an order and must never receive an Admin or private Storefront token.

## Checkout Kit note

`@shopify/checkout-kit-react-native@4.0.0` declares
`@shopify/checkout-kit-protocol` but does not publish or bundle it. The runtime
does not import it. `packages/checkout-kit-protocol` is a local resolution shim
so installs stay reproducible. Remove it when Shopify publishes the package.

## Manual launch sequence

1. Create a dev store and record `your-store.myshopify.com`.
2. Link the Hydrogen storefront: `shopify hydrogen link && shopify hydrogen env pull`.
3. Create/select the app in the Dev Dashboard, then `shopify app config link`.
4. Install the app on the dev store and confirm embedded auth and webhooks.
5. Configure markets, payments (test mode), shipping, tax, and metafields.
6. Build a native development client; implement/verify Customer Account OAuth.
7. Choose an AI model provider before exposing `apps/agent-service` anywhere.
8. Configure hosting, database migrations, secrets, and rollback procedures.
9. Create client repositories from this template; never reuse credentials.

See `docs/activation.md` and `docs/completion-record.md` for the detailed
checklists.

## Client-generation harness

Use [the executable harness guide](.agents/harness/README.md) for the complete
PRD → marketplace/service selection → responsive/admin-editable design → TDD
→ review → end-to-end verification → delivery workflow. Eighteen platform-specific
skills live in `.agents/skills/`; all client inputs, generated context and evidence
live in `context/`. Start a client in an isolated scaffold, then run:

```sh
bun run harness resume
bun run harness:find hero
bun run harness:check
bun run harness:test
```

Python 3.10+ on macOS/Linux is required for local harness tools. The harness records
and validates evidence; the coding agent executes application/provider/browser work.
Existing template content is not certified dashboard-editable by installing the harness.

WhatsApp Premium adds the optional Python-backed reporting, reviewed outreach and assistance integration. See [setup and activation](docs/whatsapp-agent-premium.md).
