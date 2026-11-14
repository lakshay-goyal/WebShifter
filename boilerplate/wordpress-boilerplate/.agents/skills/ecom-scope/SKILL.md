---
name: ecom-scope
description: Map all client requirements onto native WordPress services, plugins and custom work.
---

# WordPress scope

Read [the shared harness contract](../../harness/CONTRACT.md) and [WordPress ownership and verification](../../harness/PLATFORM.md). All client inputs, outputs, evidence and state live under repository-root `context/`. Read `context/project.json`, `state/run.json` and `handoff.md`, then retrieve only the relevant inventory entries and source. Respect `AGENTS.md` and owning module instructions. Update state, evidence, questions and handoff after meaningful progress; workers return results to the sole state-writing coordinator.

For every requirement, consult current `context/knowledge/` inventory and source. Classify reuse/configure/extend/third-party/custom/external/unsupported and name acceptance evidence. Include noncommerce operations and custom administration. Produce `context/feature-matrix.json`, `composition.json`, `solution.md` and service contracts. Resolve dependencies through `bun run agency plan --config <client-config>`; only real manifest settings are valid.

Use native WordPress administration, Gutenberg/Site Editor, WooCommerce, module settings and existing components before new code. Route service gaps through ecom-marketplace before ecom-service unless the PRD mandates a custom plugin. Track external account/plan/plugin/runtime requirements separately. Resolve how each business/content/design field is editable from the client's dashboard; developer JSON configuration alone does not satisfy that requirement. Exclude unused services with rationale. Flag native mobile as a separate app, not a capability conferred by the headless module.

## Complexity budget

Complex step: normally 2–3 supporting subfolders; apply shared folder/worker guidance in WORKFLOW.md.

Execution protocol: read [workflow v2](../../harness/WORKFLOW.md) for exact output contracts and evidence commands. Use task-scoped slice history, preserve answers and immutable proof, and refresh current acceptance after integration.

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself — the user reviews and commits.
Derive the message from files actually changed in this step:

```sh
git commit -m "ecom-scope: <short imperative summary>"
```

Keep it to one line, imperative mood, skill-scoped. Mention the key changed paths just above the block when helpful.
