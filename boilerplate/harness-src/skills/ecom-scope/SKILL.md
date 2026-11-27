---
name: ecom-scope
<!-- platform:shopify -->
description: Map every PRD service to Shopify capabilities, marketplace apps or custom work and select client surfaces.
<!-- /platform -->
<!-- platform:wordpress -->
description: Map all client requirements onto native WordPress services, plugins and custom work.
<!-- /platform -->
---

<!-- platform:shopify -->
# ecom-scope — Shopify

Read [shared execution rules](../../harness/CONTRACT.md) and [Shopify ownership and commands](../../harness/PLATFORM.md). All client inputs, outputs, context and evidence belong under repository-root `context/`. Read only the relevant records from `context/knowledge/` before opening source.

Use requirements plus context/knowledge inventories to map every requirement to reuse/configure/extend/marketplace/custom/external/unsupported. Specify source component/helper IDs, data owner, dependencies, eligibility, target API version, activation and end-to-end evidence. Cover required services beyond commerce, including native apps and operational integrations.

Write context/solution.md, composition.json, feature-matrix.json and integration-contracts.md. Default to selected surfaces, not every optional workspace. This template is Hydrogen/headless, not a Liquid theme; resolve a theme requirement explicitly. Verify official target/plan restrictions when selected rather than reusing stale eligibility claims. Route candidate third-party services through ecom-marketplace and bespoke work through ecom-service. Include admin-editable content/design models as implementation scope, not a handoff wish. Exit with every requirement selected, deferred with rationale, or visibly blocked.

## Packaging and completion

Complexity: **complex**. Suggested supporting subfolders: **2–3 (up to 4 only when each has a concrete use)**. Apply the shared folder/worker guidance in WORKFLOW.md.

<!-- /platform -->
<!-- platform:wordpress -->
# WordPress scope

Read [the shared harness contract](../../harness/CONTRACT.md) and [WordPress ownership and verification](../../harness/PLATFORM.md). All client inputs, outputs, evidence and state live under repository-root `context/`. Read `context/project.json`, `state/run.json` and `handoff.md`, then retrieve only the relevant inventory entries and source. Respect `AGENTS.md` and owning module instructions. Update state, evidence, questions and handoff after meaningful progress; workers return results to the sole state-writing coordinator.

For every requirement, consult current `context/knowledge/` inventory and source. Classify reuse/configure/extend/third-party/custom/external/unsupported and name acceptance evidence. Include noncommerce operations and custom administration. Produce `context/feature-matrix.json`, `composition.json`, `solution.md` and service contracts. Resolve dependencies through `bun run agency plan --config <client-config>`; only real manifest settings are valid.

Use native WordPress administration, Gutenberg/Site Editor, WooCommerce, module settings and existing components before new code. Route service gaps through ecom-marketplace before ecom-service unless the PRD mandates a custom plugin. Track external account/plan/plugin/runtime requirements separately. Resolve how each business/content/design field is editable from the client's dashboard; developer JSON configuration alone does not satisfy that requirement. Exclude unused services with rationale. Flag native mobile as a separate app, not a capability conferred by the headless module.

## Complexity budget

Complex step: normally 2–3 supporting subfolders; apply shared folder/worker guidance in WORKFLOW.md.
<!-- /platform -->

Execution protocol: read [workflow v2](../../harness/WORKFLOW.md) for exact output contracts and evidence commands. Use task-scoped slice history, preserve answers and immutable proof, and refresh current acceptance after integration.

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself — the user reviews and commits.
Derive the message from files actually changed in this step:

```sh
git commit -m "ecom-scope: <short imperative summary>"
```

Keep it to one line, imperative mood, skill-scoped. Mention the key changed paths just above the block when helpful.
