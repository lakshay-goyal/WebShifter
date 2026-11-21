---
name: ecom-reconcile
description: Refresh WordPress repository knowledge and invalidate stale client workflow evidence.
---

# WordPress reconcile

Read [the shared harness contract](../../harness/CONTRACT.md) and [WordPress ownership and verification](../../harness/PLATFORM.md). All client inputs, outputs, evidence and state live under repository-root `context/`. Read `context/project.json`, `state/run.json` and `handoff.md`, then retrieve only the relevant inventory entries and source. Respect `AGENTS.md` and owning module instructions. Update state, evidence, questions and handoff after meaningful progress; workers return results to the sole state-writing coordinator.

Run `python3 .agents/harness/cli.py scan` and compare the previous inventory/source fingerprints, including untracked additions and deletions. Trace affected files/input changes through requirements, components, services, tests and output artifacts. Inspect actual source and update relevant notes, not just their timestamps.

Refresh affected `context/knowledge/` records and mark dependent tasks/evidence stale. Preserve prior source/decision/evidence history and unanswered conflicts. If reusable platform knowledge changed, update vault notes/index/log and run its strict lint when present; client-only knowledge remains under context. Do not copy omitted modules into selected-only client knowledge. Refresh handoff with the smallest rework set; a price change need not restart unrelated design, while a new product/service type may invalidate checkout and scope.

## Complexity budget

Medium step: normally 1–2 supporting subfolders; apply shared folder/worker guidance in WORKFLOW.md.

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
