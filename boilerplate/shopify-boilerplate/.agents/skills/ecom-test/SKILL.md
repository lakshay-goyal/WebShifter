---
name: ecom-test
description: Write and execute failing Shopify tests for a selected requirement slice before implementation.
---

# ecom-test — Shopify

Read [shared execution rules](../../harness/CONTRACT.md) and [Shopify ownership and commands](../../harness/PLATFORM.md). All client inputs, outputs, context and evidence belong under repository-root `context/`. Read only the relevant records from `context/knowledge/` before opening source.

Select a ready task and inspect its requirement, component/helper inventory entries, current code and actual test framework. Write behavior assertions before implementation: success, relevant negative/permission paths and observable integration boundaries. Existing working behavior gets regression coverage rather than contrived failures. Client-controlled values require tests that change persisted settings and observe consumers.

Run tests and save red evidence under context/evidence/<run>/<task>/ with command, environment, source/input fingerprint, expected failure and test IDs. Missing credentials, broken syntax and test-runner setup are blocked conditions, not useful red evidence. Do not mock the very service boundary the test claims to verify. Live provider/checkout tests use isolated development resources and test payment mode. Hand off only with trustworthy failure evidence or a documented already-passing baseline for configuration-only work.

## Packaging and completion

Complexity: **medium**. Suggested supporting subfolders: **1–2**. Apply the shared folder/worker guidance in WORKFLOW.md.


Execution protocol: read [workflow v2](../../harness/WORKFLOW.md) for exact output contracts and evidence commands. Use task-scoped slice history, preserve answers and immutable proof, and refresh current acceptance after integration.

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself — the user reviews and commits.
Derive the message from files actually changed in this step:

```sh
git commit -m "ecom-test: <short imperative summary>"
```

Keep it to one line, imperative mood, skill-scoped. Mention the key changed paths just above the block when helpful.
