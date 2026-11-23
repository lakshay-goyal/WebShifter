---
name: ecom-scope
description: Map every PRD service to Shopify capabilities, marketplace apps or custom work and select client surfaces.
---

# ecom-scope — Shopify

Read [shared execution rules](../../harness/CONTRACT.md) and [Shopify ownership and commands](../../harness/PLATFORM.md). All client inputs, outputs, context and evidence belong under repository-root `context/`. Read only the relevant records from `context/knowledge/` before opening source.

Use requirements plus context/knowledge inventories to map every requirement to reuse/configure/extend/marketplace/custom/external/unsupported. Specify source component/helper IDs, data owner, dependencies, eligibility, target API version, activation and end-to-end evidence. Cover required services beyond commerce, including native apps and operational integrations.

Write context/solution.md, composition.json, feature-matrix.json and integration-contracts.md. Default to selected surfaces, not every optional workspace. This template is Hydrogen/headless, not a Liquid theme; resolve a theme requirement explicitly. Verify official target/plan restrictions when selected rather than reusing stale eligibility claims. Route candidate third-party services through ecom-marketplace and bespoke work through ecom-service. Include admin-editable content/design models as implementation scope, not a handoff wish. Exit with every requirement selected, deferred with rationale, or visibly blocked.

## Packaging and completion

Complexity: **complex**. Suggested supporting subfolders: **2–3 (up to 4 only when each has a concrete use)**. Apply the shared folder/worker guidance in WORKFLOW.md.


Execution protocol: read [workflow v2](../../harness/WORKFLOW.md) for exact output contracts and evidence commands. Use task-scoped slice history, preserve answers and immutable proof, and refresh current acceptance after integration.

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself — the user reviews and commits.
Derive the message from files actually changed in this step:

```sh
git commit -m "ecom-scope: <short imperative summary>"
```

Keep it to one line, imperative mood, skill-scoped. Mention the key changed paths just above the block when helpful.
