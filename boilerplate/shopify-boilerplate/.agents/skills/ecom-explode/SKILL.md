---
name: ecom-explode
description: Compile Shopify source, component, commerce and service inventories for efficient future retrieval.
---

# ecom-explode — Shopify

Read [shared execution rules](../../harness/CONTRACT.md) and [Shopify ownership and commands](../../harness/PLATFORM.md). All client inputs, outputs, context and evidence belong under repository-root `context/`. Read only the relevant records from `context/knowledge/` before opening source.

Read root/owning AGENTS.md, shopify-vault Home/index/Task Router, version/capability/gap notes and the actual owning source. Run the harness scan command from its help. Inspect generated context/knowledge inventories and reconcile stale prose against current code. Distinguish exported React components, live sections, pure commerce helpers, data adapters, runtime apps and extension scaffolds. Record API versions, scopes, activation requirements and actual test coverage.

Produce or refresh source-linked architecture.md, component/service notes and gaps in context/knowledge. Keep inventory source hashes and review depth; hashing is not semantic review. Include untracked first-party source and deletions; exclude .env, credentials, vendor/build/runtime data. Read source only for the relevant inventory entries instead of repeatedly loading the entire tree. Preserve immutable platform evidence. Exit when every first-party subsystem is indexed and uncertainties are explicit.

## Packaging and completion

Complexity: **complex**. Suggested supporting subfolders: **2–3 (up to 4 only when each has a concrete use)**. Apply the shared folder/worker guidance in WORKFLOW.md.


Execution protocol: read [workflow v2](../../harness/WORKFLOW.md) for exact output contracts and evidence commands. Use task-scoped slice history, preserve answers and immutable proof, and refresh current acceptance after integration.

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself — the user reviews and commits.
Derive the message from files actually changed in this step:

```sh
git commit -m "ecom-explode: <short imperative summary>"
```

Keep it to one line, imperative mood, skill-scoped. Mention the key changed paths just above the block when helpful.
