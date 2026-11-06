# Shopify agency starter

A Bun + Turborepo monorepo for Shopify agency work. It contains a Liquid theme,
a Hydrogen storefront, an embedded admin app with extensions and Functions, an
Expo mobile storefront, shared commerce/design/AI/UCP packages, and a local agent
service.

> Built from `setups.md`. Steps that need a real Shopify organization, store,
> payment account, or device signing credentials are marked manual below. They
> cannot be completed by a terminal scaffold.

## Layout

```text
apps/
  storefront/          Hydrogen 2026.10 React Router storefront (Oxygen-compatible)
  admin/               Embedded Shopify app (React Router, App Bridge, Prisma)
    extensions/        15 official extension scaffolds (see table below)
  mobile/              Expo / React Native storefront with Checkout Kit
  agent-service/       Local AI integration shell (health endpoint only)
themes/liquid/         Shopify Skeleton theme, workspace package `@agency/theme`
packages/
  commerce/            Framework-free Storefront GraphQL client + operations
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
bun run check:theme    # turbo run check --filter=@agency/theme

bun run theme:dev      # shopify theme dev for themes/liquid
bun run theme:pull     # pull the store's theme into themes/liquid
bun run theme:push     # push themes/liquid as an unpublished review theme

bun run --cwd apps/storefront dev
bun run --cwd apps/mobile dev
bun run --cwd apps/admin dev
bun run --cwd apps/agent-service dev
```

The Liquid theme is the `@agency/theme` workspace package. Its `build`,
`typecheck`, and `check` tasks all run `shopify theme check`, so the theme is
validated by the same `turbo run typecheck` / `turbo run build` commands as the
JavaScript apps. Set `SHOPIFY_STORE=your-store.myshopify.com` before using the
theme dev/pull/push commands.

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
| Liquid theme | `themes/liquid` (Skeleton, `@agency/theme`) | `bun run check:theme`; included in Turbo typecheck/build | `shopify theme dev/push` against a store; publish or keep unpublished |
| Hydrogen storefront | `apps/storefront` (2026.10.2) | typecheck, build | `shopify hydrogen link`, `env pull`, Oxygen deploy |
| Embedded admin app | `apps/admin` | typecheck, build, `shopify app build` | Create/link a real app, install on a store, set scopes, production DB |
| Theme app extension | `storefront-widgets` | bundle build | Enable block/embed in the theme editor |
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
5. Set the theme preview, then push an unpublished review theme.
6. Configure markets, payments (test mode), shipping, tax, and metafields.
7. Build a native development client; implement/verify Customer Account OAuth.
8. Choose an AI model provider before exposing `apps/agent-service` anywhere.
9. Configure hosting, database migrations, secrets, and rollback procedures.
10. Create client repositories from this template; never reuse credentials.

See `docs/activation.md` and `docs/completion-record.md` for the detailed
checklists.
