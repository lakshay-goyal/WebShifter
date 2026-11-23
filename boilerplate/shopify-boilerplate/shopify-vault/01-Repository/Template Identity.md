---
title: "Template identity"
type: "repository"
updated: "2026-11-06"
status: "guidance"
summary: "The actual workspace is a Shopify agency starter; Typebot is not present in the inspected code."
sources: []
repo_paths: ["package.json", "README.md", "setups.md", "docs/completion-record.md", "apps/storefront/package.json", "apps/admin/package.json", "apps/mobile/package.json", "apps/agent-service/src/server.ts"]
tags: ["shopify", "repository"]
api_versions: []
---

# Template identity

## Observed repository

The root package is `shopify-agency-starter`, a private Bun 1.3.14 workspace driven by Turborepo. Node is constrained to `>=24 <25`. Workspaces cover `apps/*`, `packages/*`, and `apps/admin/extensions/*`.

- `apps/storefront`: Hydrogen 2026.10.2 with React Router and React 19, worker-compatible SSR, storefront UI, request handlers, customer-account helpers, and a mock.shop fallback.
- `apps/admin`: official-style React Router embedded application with App Bridge, Prisma session storage, authenticated routes, webhook/compliance handlers, and 14 extension scaffolds.
- `apps/mobile`: Expo 58 / React Native storefront with a product list, single-variant buy action, and Checkout Kit 4.0.0.
- `apps/agent-service`: Node HTTP server bound to localhost:4100, exposing only `GET /health`. It is not a chat or agent runtime.
- Shared packages: commerce client/operations, JSON design tokens, AI commerce policy, UCP discovery, and the local Checkout Kit protocol resolution shim.

## Typebot ambiguity

The user referred to a “Typebot” template. A case-insensitive search of project text, including hidden configuration while excluding dependencies and Git internals, found no Typebot integration. This vault uses the **current Shopify template** as its baseline. It does not assume that Typebot was intended to mean Turborepo, and it does not invent a Typebot service.

If a Typebot project is later supplied, ingest its architecture and versioned documentation, then record its owner, authentication, webhook entry points, storage, data retention, tenant isolation, tool approval behavior, and customer-facing UI. Link it to [[07-Agents/AI Service and Tool Safety]] and [[09-Playbooks/Integrate an External Service]]. A workflow-builder embed must never receive Admin tokens or be treated as proof of payment authorization.

## Evidence precedence

For **what exists**, trust source files and actual command results, then the root README, then prior completion records. `setups.md` describes intended setup; it is not evidence that merchant accounts or services were activated. For **Shopify contracts**, read current official documentation and the versioned schema, while preserving local template helpers. When the two disagree, record the gap and resolve it before changing an integration.

No application code was changed to create the vault. Repository findings in these notes describe the inspection baseline and recommended future work.

## Related notes

[[01-Repository/Capability Matrix]] · [[01-Repository/Version Matrix]] · [[01-Repository/Consistency Register]]

## Repository evidence

- [package.json](../../package.json)
- [README.md](../../README.md)
- [setups.md](../../setups.md)
- [docs/completion-record.md](../../docs/completion-record.md)
- [apps/storefront/package.json](../../apps/storefront/package.json)
- [apps/admin/package.json](../../apps/admin/package.json)
- [apps/mobile/package.json](../../apps/mobile/package.json)
- [apps/agent-service/src/server.ts](../../apps/agent-service/src/server.ts)
