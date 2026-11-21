---
name: ecom-plan
description: Build a requirement-complete WordPress task graph and test plan.
---

# WordPress plan

Read [the shared harness contract](../../harness/CONTRACT.md) and [WordPress ownership and verification](../../harness/PLATFORM.md). All client inputs, outputs, evidence and state live under repository-root `context/`. Read `context/project.json`, `state/run.json` and `handoff.md`, then retrieve only the relevant inventory entries and source. Respect `AGENTS.md` and owning module instructions. Update state, evidence, questions and handoff after meaningful progress; workers return results to the sole state-writing coordinator.

Read scoped requirements, marketplace decisions, design, editability map and catalog. Produce `context/tasks.json` and `test-plan.md` covering EVERY selected service, not only storefront pages. Map requirement -> implementation paths -> tests -> activation -> acceptance evidence. Include admin edit/save/reload/propagation, responsive web, and native device tests when selected.

Split into vertical slices with ready/blocked status, dependencies, shared contracts, owned paths and commands. Plan unit/integration/browser/provider checks; include negative permissions, invalid input, failure/retry/idempotency, cache isolation and plugin coexistence as relevant. Schedule shared theme/config/schema/token edits under one owner. Default to 2–3 workers for independent tasks, normally cap at 5 and only exceptional complexity up to 10, bounded by runtime capacity. Plan red before implementation and integrated tests after merge. Unsupported requirements remain explicit blockers rather than disappearing.

## Complexity budget

Complex step: normally 2–3 supporting subfolders; apply shared folder/worker guidance in WORKFLOW.md.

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
