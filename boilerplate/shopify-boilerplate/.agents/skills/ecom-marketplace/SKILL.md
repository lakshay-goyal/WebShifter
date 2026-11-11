---
name: ecom-marketplace
description: Research Shopify marketplace apps and choose the least-cost compatible solution that satisfies client service requirements.
---

# ecom-marketplace — Shopify

Read [shared execution rules](../../harness/CONTRACT.md) and [Shopify ownership and commands](../../harness/PLATFORM.md). All client inputs, outputs, context and evidence belong under repository-root `context/`. Read only the relevant records from `context/knowledge/` before opening source.

Read [selection procedure](references/selection.md). Start with native Shopify capability and already installed/selected services, then search the official Shopify App Store and vendor documentation for each unmet requirement. Compare viable candidates with dated pricing and requirement-level fit. Verify Hydrogen/headless support independently of theme widget support; inspect APIs, webhooks, checkout compatibility, permissions and merchant-admin controls.

Write context/services/marketplace.json and selection.md with evidence URLs, retrieval date, plan/limits, costs at forecast usage, exclusions, integration effort and migration/uninstall behavior. Choose the lowest realistic total-cost option that satisfies all mandatory requirements; unknown cost or compatibility is unresolved, never free or compatible by default. If none qualifies, document the gap and route custom work to ecom-service. Do not install, purchase or subscribe outside existing authorization. Required paid choices become concrete decisions with exact plan and cost before requesting any missing approval.

## Packaging and completion

Complexity: **complex**. Suggested supporting subfolders: **2–3 (up to 4 only when each has a concrete use)**. Apply the shared folder/worker guidance in WORKFLOW.md.


Execution protocol: read [workflow v2](../../harness/WORKFLOW.md) for exact output contracts and evidence commands. Use task-scoped slice history, preserve answers and immutable proof, and refresh current acceptance after integration.
