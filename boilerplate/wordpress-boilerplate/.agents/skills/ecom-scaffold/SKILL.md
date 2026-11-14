---
name: ecom-scaffold
description: Create a standalone WordPress client composition with isolated context and credentials.
---

# WordPress scaffold

Read [the shared harness contract](../../harness/CONTRACT.md) and [WordPress ownership and verification](../../harness/PLATFORM.md). All client inputs, outputs, evidence and state live under repository-root `context/`. Read `context/project.json`, `state/run.json` and `handoff.md`, then retrieve only the relevant inventory entries and source. Respect `AGENTS.md` and owning module instructions. Update state, evidence, questions and handoff after meaningful progress; workers return results to the sole state-writing coordinator.

Resolve requirements into a client config, run `bun run agency plan --config <client-config>` and `bun run agency validate --config <client-config>`, then scaffold to a new destination with `bun run agency scaffold --config <client-config> --out <new-client-path>`. Never use --force for a routine rerun. The scaffolder carries `.agents` and initializes a fresh `context/`; it does not copy another client's context, credentials, database or uploads.

Transfer only this client's explicitly identified intake/assets/products and answers from a pre-scaffold staging context, without overwriting generated identity or existing answers. Record template commit, composition and input provenance. Use client-local generated knowledge for selected-only source; the whole template vault is not automatically copied. Run `python3 .agents/harness/cli.py scan` in the output, install dependencies and bootstrap only its isolated development runtime. Record prerequisites and real results. Do not equate successful copying with installed providers or a working store.

## Complexity budget

Medium step: normally 1–2 supporting subfolders; apply shared folder/worker guidance in WORKFLOW.md.

Execution protocol: read [workflow v2](../../harness/WORKFLOW.md) for exact output contracts and evidence commands. Use task-scoped slice history, preserve answers and immutable proof, and refresh current acceptance after integration.

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself — the user reviews and commits.
Derive the message from files actually changed in this step:

```sh
git commit -m "ecom-scaffold: <short imperative summary>"
```

Keep it to one line, imperative mood, skill-scoped. Mention the key changed paths just above the block when helpful.
