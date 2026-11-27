---
name: ecom-explode
<!-- platform:shopify -->
description: Compile Shopify source, component, commerce and service inventories for efficient future retrieval.
<!-- /platform -->
<!-- platform:wordpress -->
description: Inventory WordPress components, service modules and commerce classes for reusable client context.
<!-- /platform -->
---

<!-- platform:shopify -->
# ecom-explode — Shopify

Read [shared execution rules](../../harness/CONTRACT.md) and [Shopify ownership and commands](../../harness/PLATFORM.md). All client inputs, outputs, context and evidence belong under repository-root `context/`. Read only the relevant records from `context/knowledge/` before opening source.

Read root/owning AGENTS.md, shopify-vault Home/index/Task Router, version/capability/gap notes and the actual owning source. Run the harness scan command from its help. Inspect generated context/knowledge inventories and reconcile stale prose against current code. Distinguish exported React components, live sections, pure commerce helpers, data adapters, runtime apps and extension scaffolds. Record API versions, scopes, activation requirements and actual test coverage.

Produce or refresh source-linked architecture.md, component/service notes and gaps in context/knowledge. Keep inventory source hashes and review depth; hashing is not semantic review. Include untracked first-party source and deletions; exclude .env, credentials, vendor/build/runtime data. Read source only for the relevant inventory entries instead of repeatedly loading the entire tree. Preserve immutable platform evidence. Exit when every first-party subsystem is indexed and uncertainties are explicit.

## Packaging and completion

Complexity: **complex**. Suggested supporting subfolders: **2–3 (up to 4 only when each has a concrete use)**. Apply the shared folder/worker guidance in WORKFLOW.md.

<!-- /platform -->
<!-- platform:wordpress -->
# WordPress explode

Read [the shared harness contract](../../harness/CONTRACT.md) and [WordPress ownership and verification](../../harness/PLATFORM.md). All client inputs, outputs, evidence and state live under repository-root `context/`. Read `context/project.json`, `state/run.json` and `handoff.md`, then retrieve only the relevant inventory entries and source. Respect `AGENTS.md` and owning module instructions. Update state, evidence, questions and handoff after meaningful progress; workers return results to the sole state-writing coordinator.

Run `python3 .agents/harness/cli.py scan`. Inspect the generated `context/knowledge/` inventories and resolve only changed source. Start with the existing vault Home, Task Router and consistency/version notes. Index module manifests, PHP component contracts, live sections, commerce classes, REST surfaces, tests, plugin dependencies and service activation gaps. Record source paths, fingerprints and review depth; a hash is not semantic review.

Do not copy private inputs, secrets, core/vendor/runtime trees or the entire raw vault into prompts. Distinguish code present, composition selected, installed/configured, externally activated and verified. Reconcile conflicts against source and append durable findings to the vault when present. Output `context/knowledge/architecture.md` with subsystem boundaries, gaps and the smallest reading sets. Initial exploration is one baseline followed by incremental updates, never a permanent truth snapshot.

## Complexity budget

Medium step: normally 1–2 supporting subfolders; apply shared folder/worker guidance in WORKFLOW.md.
<!-- /platform -->

Execution protocol: read [workflow v2](../../harness/WORKFLOW.md) for exact output contracts and evidence commands. Use task-scoped slice history, preserve answers and immutable proof, and refresh current acceptance after integration.

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself — the user reviews and commits.
Derive the message from files actually changed in this step:

```sh
git commit -m "ecom-explode: <short imperative summary>"
```

Keep it to one line, imperative mood, skill-scoped. Mention the key changed paths just above the block when helpful.
