# Completion record

Verified locally on 6 November 2026. Update this file after each client release;
do not record a feature as working without the evidence listed.

| Area | Result in this repository | Evidence | Remaining work |
|---|---|---|---|
| Workspace / Git / CI | Bun workspaces, Turbo tasks, GitHub Actions validate workflow | `bun install`, `turbo` dry runs | Run CI on the client repository |
| Liquid | Skeleton theme in `themes/liquid`, Turbo workspace `@agency/theme` | `bun run check:theme` (40 files, no offenses), included in `turbo run typecheck` / `build` | Store preview, content, accessibility, QA |
| Hydrogen | 2026.10.2 React Router template | typecheck + production build (`dist/client`, `dist/server`) | Link store, accounts, Oxygen deploy |
| Admin app | React Router template with Prisma sessions | typecheck + production build + `shopify app build` | Real app record, install, production DB/host |
| Extensions / Functions | 15 official scaffolds | all bundles build; 12 Function tests pass | Target placement, plan eligibility, activation |
| Webhooks | uninstall, scopes update, product update, 3 compliance routes | typecheck | Real delivery, duplicate, retry, cleanup |
| Commerce package | Public Storefront client, product/cart operations | 2 unit tests | Generated operation types, buyer context |
| Mobile | Expo 58 + Checkout Kit 4.0.0 screen | typecheck | Dev build, OAuth, device tests, EAS signing |
| AI | `@agency/ai` policy + local health service | typecheck | Model, tools, auth, UI, evaluations, hosting |
| UCP / MCP | Discovery helper + developer MCP config | typecheck | Agent profile, negotiated schemas, auth |
| Merchant services | Checklist in `docs/activation.md` | — | Client-specific settings and approvals |
| Checkout Kit install | Local protocol shim | `bun install` | Replace shim when Shopify publishes the package |

## Known warnings

`bunx expo-doctor` passes 19/20 checks. The remaining check reports duplicate
`react` copies because the monorepo intentionally keeps the admin template on
React 18 while Expo 58 and Hydrogen use React 19. This is expected for this
workspace layout; verify a native development build on both platforms before
release. Do not force one React version across all apps.

## Commands used

```bash
bun install
bun run typecheck
bun run test
bun run build
bun run check:theme
bun run theme:dev     # manual, against the dev store
cd apps/admin && bunx shopify app build --skip-dependencies-installation
```

## Not executed

Shopify login, app creation/linking, theme preview/push, Hydrogen link/env pull,
authenticated store operations, native builds, EAS signing, Oxygen/host
deployments, and real webhook deliveries. These require external accounts and
must be completed per client.
