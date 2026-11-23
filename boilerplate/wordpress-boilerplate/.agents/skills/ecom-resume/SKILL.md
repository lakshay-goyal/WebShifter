---
name: ecom-resume
description: Restore a WordPress project session from persistent context and select ready work.
---

# WordPress resume

Read [the shared harness contract](../../harness/CONTRACT.md) and [WordPress ownership and verification](../../harness/PLATFORM.md). All client inputs, outputs, evidence and state live under repository-root `context/`. Read `context/project.json`, `state/run.json` and `handoff.md`, then retrieve only the relevant inventory entries and source. Respect `AGENTS.md` and owning module instructions. Update state, evidence, questions and handoff after meaningful progress; workers return results to the sole state-writing coordinator.

Run `python3 .agents/harness/cli.py resume`. Read `context/project.json`, state, handoff and current requirements/tasks; confirm exact client repository before any action. Compare code/input fingerprints and reconcile drift before trusting previous completion. Preserve user edits/answers and inspect interrupted tasks/worker leases.

Prepare a compact task packet with requirement IDs, acceptance criteria, relevant inventory entries/vault notes, owning paths, contracts, tests and next skill. Continue the next authorized ready task; blocked inputs should not stop independent work. End with updated evidence/state/handoff and the exact next action, even when work remains blocked.

## Complexity budget

Simple step: normally 0–1 supporting subfolders; apply shared folder/worker guidance in WORKFLOW.md.

Execution protocol: read [workflow v2](../../harness/WORKFLOW.md) for exact output contracts and evidence commands. Use task-scoped slice history, preserve answers and immutable proof, and refresh current acceptance after integration.
Read `context/state/next-task.json` after resume; choose a ready task and retrieve only its relevant inventory records.

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself — the user reviews and commits.
Derive the message from files actually changed in this step:

```sh
git commit -m "ecom-resume: <short imperative summary>"
```

Keep it to one line, imperative mood, skill-scoped. Mention the key changed paths just above the block when helpful.
