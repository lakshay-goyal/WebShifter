---
name: ecom-service
<!-- platform:shopify -->
description: Build or integrate PRD-required Shopify apps, Functions, extensions, backend services and third-party systems.
<!-- /platform -->
<!-- platform:wordpress -->
description: Build or integrate a custom WordPress plugin, module or noncommerce service required by the PRD.
<!-- /platform -->
---

<!-- platform:shopify -->
# ecom-service — Shopify

Read [shared execution rules](../../harness/CONTRACT.md) and [Shopify ownership and commands](../../harness/PLATFORM.md). All client inputs, outputs, context and evidence belong under repository-root `context/`. Read only the relevant records from `context/knowledge/` before opening source.

Read [service routing](references/services.md), exact PRD requirement and marketplace decision. Reuse a qualifying existing capability/app before building custom work. When the PRD explicitly requires bespoke functionality or marketplace gaps remain, choose the correct owner: authenticated embedded app, Function, UI extension, webhook/Flow endpoint, background service or external connector. Do not implement sensitive Admin operations in Hydrogen/browser/native clients.

Create context/services/<service-id>/contract.md, activation.md and operations.md. Specify data/tenant identity, scopes, auth, admin settings, API versions, events, retries/idempotency, failure UI, rate limits and ownership. Use ecom-test/implement for code slices and actual provider sandbox verification. Ship admin controls for business values; no fixed merchant IDs/thresholds/URLs/secrets in application code. Include migration, uninstall/data retention and rollback. AI/UCP/Sidekick shells need real auth, tools and approval enforcement if selected; their presence is not implementation. Exit only when scoped service behavior and activation have evidence or explicit blockers.

## Packaging and completion

Complexity: **complex**. Suggested supporting subfolders: **2–3 (up to 4 only when each has a concrete use)**. Apply the shared folder/worker guidance in WORKFLOW.md.

<!-- /platform -->
<!-- platform:wordpress -->
# WordPress service

Read [the shared harness contract](../../harness/CONTRACT.md) and [WordPress ownership and verification](../../harness/PLATFORM.md). All client inputs, outputs, evidence and state live under repository-root `context/`. Read `context/project.json`, `state/run.json` and `handoff.md`, then retrieve only the relevant inventory entries and source. Respect `AGENTS.md` and owning module instructions. Update state, evidence, questions and handoff after meaningful progress; workers return results to the sole state-writing coordinator.

Read [service delivery contract](references/services.md). Start from the requirement and marketplace decision: integrate a suitable maintained plugin before building equivalent functionality unless custom work is required. Separate client-specific logic from shared template code. Choose a normal installable plugin when requested distribution/lifecycle requires one, or the repository's MU service-module contract for composed behavior.

Use `bun run agency new-module <id>` for a new module; declare required plugins/dependencies/settings, actual admin controls and runtime readers. Design endpoints, auth/capabilities, storage, migrations, background jobs, retries/idempotency, audit/observability and uninstall/data retention as needed. MU modules do not receive ordinary activation hooks. Never implement business logic in theme templates.

Write tests before implementation and verify full service boundaries: booking reservation, membership entitlement, CRM delivery, email receipt, signed webhook, AI/MCP authorization, or other PRD acceptance behavior. Noncommerce requirements receive the same task/evidence/release gates as checkout. Verify plugin coexistence, upgrade/rollback and client administration. A generated plugin directory is not a completed service.

## Complexity budget

Complex step: normally 2–3 supporting subfolders; apply shared folder/worker guidance in WORKFLOW.md.
<!-- /platform -->

Execution protocol: read [workflow v2](../../harness/WORKFLOW.md) for exact output contracts and evidence commands. Use task-scoped slice history, preserve answers and immutable proof, and refresh current acceptance after integration.

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself — the user reviews and commits.
Derive the message from files actually changed in this step:

```sh
git commit -m "ecom-service: <short imperative summary>"
```

Keep it to one line, imperative mood, skill-scoped. Mention the key changed paths just above the block when helpful.
