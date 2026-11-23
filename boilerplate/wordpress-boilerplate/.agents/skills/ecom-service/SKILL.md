---
name: ecom-service
description: Build or integrate a custom WordPress plugin, module or noncommerce service required by the PRD.
---

# WordPress service

Read [the shared harness contract](../../harness/CONTRACT.md) and [WordPress ownership and verification](../../harness/PLATFORM.md). All client inputs, outputs, evidence and state live under repository-root `context/`. Read `context/project.json`, `state/run.json` and `handoff.md`, then retrieve only the relevant inventory entries and source. Respect `AGENTS.md` and owning module instructions. Update state, evidence, questions and handoff after meaningful progress; workers return results to the sole state-writing coordinator.

Read [service delivery contract](references/services.md). Start from the requirement and marketplace decision: integrate a suitable maintained plugin before building equivalent functionality unless custom work is required. Separate client-specific logic from shared template code. Choose a normal installable plugin when requested distribution/lifecycle requires one, or the repository's MU service-module contract for composed behavior.

Use `bun run agency new-module <id>` for a new module; declare required plugins/dependencies/settings, actual admin controls and runtime readers. Design endpoints, auth/capabilities, storage, migrations, background jobs, retries/idempotency, audit/observability and uninstall/data retention as needed. MU modules do not receive ordinary activation hooks. Never implement business logic in theme templates.

Write tests before implementation and verify full service boundaries: booking reservation, membership entitlement, CRM delivery, email receipt, signed webhook, AI/MCP authorization, or other PRD acceptance behavior. Noncommerce requirements receive the same task/evidence/release gates as checkout. Verify plugin coexistence, upgrade/rollback and client administration. A generated plugin directory is not a completed service.

## Complexity budget

Complex step: normally 2–3 supporting subfolders; apply shared folder/worker guidance in WORKFLOW.md.

Execution protocol: read [workflow v2](../../harness/WORKFLOW.md) for exact output contracts and evidence commands. Use task-scoped slice history, preserve answers and immutable proof, and refresh current acceptance after integration.

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself — the user reviews and commits.
Derive the message from files actually changed in this step:

```sh
git commit -m "ecom-service: <short imperative summary>"
```

Keep it to one line, imperative mood, skill-scoped. Mention the key changed paths just above the block when helpful.
