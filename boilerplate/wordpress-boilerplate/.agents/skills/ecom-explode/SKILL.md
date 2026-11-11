---
name: ecom-explode
description: Inventory WordPress components, service modules and commerce classes for reusable client context.
---

# WordPress explode

Read [the shared harness contract](../../harness/CONTRACT.md) and [WordPress ownership and verification](../../harness/PLATFORM.md). All client inputs, outputs, evidence and state live under repository-root `context/`. Read `context/project.json`, `state/run.json` and `handoff.md`, then retrieve only the relevant inventory entries and source. Respect `AGENTS.md` and owning module instructions. Update state, evidence, questions and handoff after meaningful progress; workers return results to the sole state-writing coordinator.

Run `python3 .agents/harness/cli.py scan`. Inspect the generated `context/knowledge/` inventories and resolve only changed source. Start with the existing vault Home, Task Router and consistency/version notes. Index module manifests, PHP component contracts, live sections, commerce classes, REST surfaces, tests, plugin dependencies and service activation gaps. Record source paths, fingerprints and review depth; a hash is not semantic review.

Do not copy private inputs, secrets, core/vendor/runtime trees or the entire raw vault into prompts. Distinguish code present, composition selected, installed/configured, externally activated and verified. Reconcile conflicts against source and append durable findings to the vault when present. Output `context/knowledge/architecture.md` with subsystem boundaries, gaps and the smallest reading sets. Initial exploration is one baseline followed by incremental updates, never a permanent truth snapshot.

## Complexity budget

Medium step: normally 1–2 supporting subfolders; apply shared folder/worker guidance in WORKFLOW.md.

Execution protocol: read [workflow v2](../../harness/WORKFLOW.md) for exact output contracts and evidence commands. Use task-scoped slice history, preserve answers and immutable proof, and refresh current acceptance after integration.
