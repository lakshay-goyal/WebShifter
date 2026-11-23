---
name: ecom-marketplace
description: Compare WordPress and WooCommerce plugins against requirements and total operating cost.
---

# WordPress marketplace

Read [the shared harness contract](../../harness/CONTRACT.md) and [WordPress ownership and verification](../../harness/PLATFORM.md). All client inputs, outputs, evidence and state live under repository-root `context/`. Read `context/project.json`, `state/run.json` and `handoff.md`, then retrieve only the relevant inventory entries and source. Respect `AGENTS.md` and owning module instructions. Update state, evidence, questions and handoff after meaningful progress; workers return results to the sole state-writing coordinator.

Read [the marketplace evaluation contract](references/selection.md). Search official WordPress Plugin Directory, WooCommerce Marketplace and candidate vendor documentation/pricing live for the selected requirement. Compare existing module reuse and at least two viable plugins when available; document a single-candidate constraint honestly. Do not rely on cached pricing or invent compatibility.

Write `context/services/marketplace-decisions.json` with requirement IDs, sources/retrieval dates, candidate feature coverage, native Block Checkout/HPOS compatibility where relevant, supported WP/PHP/Woo versions, headless/native API support, security/maintenance evidence, client admin UI, licensing and total cost at client volume. Reject candidates missing mandatory requirements even if free. Prefer the lowest total cost among suitable maintained choices; include custom development/maintenance only if existing solutions fail requirements or the PRD requires ownership/custom behavior. Separate recommend, approved, installed, configured and verified states. Do not purchase, subscribe or connect production merely because a candidate is recommended.

## Complexity budget

Complex step: normally 2–3 supporting subfolders; apply shared folder/worker guidance in WORKFLOW.md.

Execution protocol: read [workflow v2](../../harness/WORKFLOW.md) for exact output contracts and evidence commands. Use task-scoped slice history, preserve answers and immutable proof, and refresh current acceptance after integration.

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself — the user reviews and commits.
Derive the message from files actually changed in this step:

```sh
git commit -m "ecom-marketplace: <short imperative summary>"
```

Keep it to one line, imperative mood, skill-scoped. Mention the key changed paths just above the block when helpful.
