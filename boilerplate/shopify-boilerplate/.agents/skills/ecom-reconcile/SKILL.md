---
name: ecom-reconcile
description: Refresh changed Shopify knowledge and invalidate dependent tasks and evidence without repeating a full exploration.
---

# ecom-reconcile — Shopify

Read [shared execution rules](../../harness/CONTRACT.md) and [Shopify ownership and commands](../../harness/PLATFORM.md). All client inputs, outputs, context and evidence belong under repository-root `context/`. Read only the relevant records from `context/knowledge/` before opening source.

Compare first-party source and context input fingerprints, including untracked additions/deletions, with saved inventory. Identify affected components/helpers/services, requirements, tests and stage artifacts. Inspect changed source; reconcile stale vault notes rather than merely rebaseline. An unchanged requirement does not make old evidence valid after its runtime dependency changes.

Regenerate relevant context/knowledge indexes and write drift.md with confirmed changes, contradictions, invalidated evidence and next work. Preserve prior decisions/raw captures and record supersession. Update platform vault notes/index/log only for durable reusable findings, then run its lint. Client-private facts remain in context. Reconcile PRD answers, moodboard/catalog changes and admin model revisions against downstream design/test/implementation tasks. Resume unaffected work and explicitly rerun affected checks.

## Packaging and completion

Complexity: **medium**. Suggested supporting subfolders: **1–2**. Apply the shared folder/worker guidance in WORKFLOW.md.


Execution protocol: read [workflow v2](../../harness/WORKFLOW.md) for exact output contracts and evidence commands. Use task-scoped slice history, preserve answers and immutable proof, and refresh current acceptance after integration.

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself — the user reviews and commits.
Derive the message from files actually changed in this step:

```sh
git commit -m "ecom-reconcile: <short imperative summary>"
```

Keep it to one line, imperative mood, skill-scoped. Mention the key changed paths just above the block when helpful.


## Generated output quality

Read [QUALITY.md](../../harness/QUALITY.md) for the executable output acceptance
contracts, evidence formats, platform-neutral rubric and current limitations.

Refresh the content ledger with `bun run harness:content --refresh`: archive prior dispositions, retain unchanged leaf/media mappings and reset changed inputs/roles to pending. Review removed fields/products without deleting live records by omission. Reconcile the quality plan, actual human approval, source-bound observations and independent review after drift; do not merely refresh hashes to preserve an old green status.
