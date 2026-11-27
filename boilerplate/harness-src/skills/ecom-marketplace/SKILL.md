---
name: ecom-marketplace
<!-- platform:shopify -->
description: Research Shopify marketplace apps and choose the least-cost compatible solution that satisfies client service requirements.
<!-- /platform -->
<!-- platform:wordpress -->
description: Compare WordPress and WooCommerce plugins against requirements and total operating cost.
<!-- /platform -->
---

<!-- platform:shopify -->
# ecom-marketplace — Shopify

Read [shared execution rules](../../harness/CONTRACT.md) and [Shopify ownership and commands](../../harness/PLATFORM.md). All client inputs, outputs, context and evidence belong under repository-root `context/`. Read only the relevant records from `context/knowledge/` before opening source.

Read [selection procedure](references/selection.md). Start with native Shopify capability and already installed/selected services, then search the official Shopify App Store and vendor documentation for each unmet requirement. Compare viable candidates with dated pricing and requirement-level fit. Verify Hydrogen/headless support independently of theme widget support; inspect APIs, webhooks, checkout compatibility, permissions and merchant-admin controls.

Write context/services/marketplace.json and selection.md with evidence URLs, retrieval date, plan/limits, costs at forecast usage, exclusions, integration effort and migration/uninstall behavior. Choose the lowest realistic total-cost option that satisfies all mandatory requirements; unknown cost or compatibility is unresolved, never free or compatible by default. If none qualifies, document the gap and route custom work to ecom-service. Do not install, purchase or subscribe outside existing authorization. Required paid choices become concrete decisions with exact plan and cost before requesting any missing approval.

## Packaging and completion

Complexity: **complex**. Suggested supporting subfolders: **2–3 (up to 4 only when each has a concrete use)**. Apply the shared folder/worker guidance in WORKFLOW.md.

<!-- /platform -->
<!-- platform:wordpress -->
# WordPress marketplace

Read [the shared harness contract](../../harness/CONTRACT.md) and [WordPress ownership and verification](../../harness/PLATFORM.md). All client inputs, outputs, evidence and state live under repository-root `context/`. Read `context/project.json`, `state/run.json` and `handoff.md`, then retrieve only the relevant inventory entries and source. Respect `AGENTS.md` and owning module instructions. Update state, evidence, questions and handoff after meaningful progress; workers return results to the sole state-writing coordinator.

Read [the marketplace evaluation contract](references/selection.md). Search official WordPress Plugin Directory, WooCommerce Marketplace and candidate vendor documentation/pricing live for the selected requirement. Compare existing module reuse and at least two viable plugins when available; document a single-candidate constraint honestly. Do not rely on cached pricing or invent compatibility.

Write `context/services/marketplace-decisions.json` with requirement IDs, sources/retrieval dates, candidate feature coverage, native Block Checkout/HPOS compatibility where relevant, supported WP/PHP/Woo versions, headless/native API support, security/maintenance evidence, client admin UI, licensing and total cost at client volume. Reject candidates missing mandatory requirements even if free. Prefer the lowest total cost among suitable maintained choices; include custom development/maintenance only if existing solutions fail requirements or the PRD requires ownership/custom behavior. Separate recommend, approved, installed, configured and verified states. Do not purchase, subscribe or connect production merely because a candidate is recommended.

## Complexity budget

Complex step: normally 2–3 supporting subfolders; apply shared folder/worker guidance in WORKFLOW.md.
<!-- /platform -->

Execution protocol: read [workflow v2](../../harness/WORKFLOW.md) for exact output contracts and evidence commands. Use task-scoped slice history, preserve answers and immutable proof, and refresh current acceptance after integration.

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself — the user reviews and commits.
Derive the message from files actually changed in this step:

```sh
git commit -m "ecom-marketplace: <short imperative summary>"
```

Keep it to one line, imperative mood, skill-scoped. Mention the key changed paths just above the block when helpful.
