---
name: ecom-plan
description: Create a Shopify requirement-traced test plan and dependency graph for bounded parallel execution.
---

# ecom-plan — Shopify

Read [shared execution rules](../../harness/CONTRACT.md) and [Shopify ownership and commands](../../harness/PLATFORM.md). All client inputs, outputs, context and evidence belong under repository-root `context/`. Read only the relevant records from `context/knowledge/` before opening source.

Read scope, component/service inventory, catalog, marketplace decisions, design and editability model. Create context/tasks.json and test-plan.md with stable IDs, requirement links, owned files, dependencies, API/data contracts, acceptance criteria, tests, activation tasks and evidence paths. Slice work vertically by observable journey; include services/mobile as first-class tasks.

Plan all chosen scenarios, then run red/green per slice. Define cross-service tests, userErrors/partial GraphQL failures, identity boundaries, stock/variants, market currency, provider retry/idempotency, permissions and dashboard editing where applicable. Responsive web checks are mandatory; native device checks are required only when selected. Schedule shared tokens/contracts before parallel consumers. Assign 2–3 workers when useful, normal maximum 5 and exceptional maximum 10, always bounded by available runtime slots and independent tasks. Coordinator owns shared state/config/schema/lockfiles. Exit with no orphan requirement or unnamed verification owner.

## Packaging and completion

Complexity: **complex**. Suggested supporting subfolders: **2–3 (up to 4 only when each has a concrete use)**. Apply the shared folder/worker guidance in WORKFLOW.md.


Execution protocol: read [workflow v2](../../harness/WORKFLOW.md) for exact output contracts and evidence commands. Use task-scoped slice history, preserve answers and immutable proof, and refresh current acceptance after integration.

Client design requirement: follow [DESIGN.md](../../harness/DESIGN.md).
Capture audience and product genre separately from evidence-based gender relevance;
justify brand choices beyond color and use real component parameters/tokens/slots.
Preserve the approved direction through implementation; review actual responsive
UI and states using the named evidence checks before delivery.

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself — the user reviews and commits.
Derive the message from files actually changed in this step:

```sh
git commit -m "ecom-plan: <short imperative summary>"
```

Keep it to one line, imperative mood, skill-scoped. Mention the key changed paths just above the block when helpful.


## Generated output quality

Read [QUALITY.md](../../harness/QUALITY.md) for the executable output acceptance
contracts, evidence formats, platform-neutral rubric and current limitations.

Turn each quality-plan page assertion, supplied-field/media disposition and observed state/viewport requirement into executable acceptance work. Include full-body content, relevant attribute facets, fixture/live parity, same-size controls, crops, font/contrast states, keyboard/zoom and real merchant editing. Plan original or extended components when the reference principle cannot be represented by the current adapter; do not add generic widgets or section quotas.
