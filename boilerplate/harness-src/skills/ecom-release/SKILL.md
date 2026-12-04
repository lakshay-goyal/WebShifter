---
name: ecom-release
<!-- platform:shopify -->
description: Release an authorized Shopify client solution with service activation, admin editing and operational handoff evidence.
<!-- /platform -->
<!-- platform:wordpress -->
description: Release a verified WordPress client application and all selected services with operational handoff.
<!-- /platform -->
---

<!-- platform:shopify -->
# ecom-release — Shopify

Read [shared execution rules](../../harness/CONTRACT.md) and [Shopify ownership and commands](../../harness/PLATFORM.md). All client inputs, outputs, context and evidence belong under repository-root `context/`. Read only the relevant records from `context/knowledge/` before opening source.

Require reviewed integrated revision, complete requirement/service matrix and three-layer editability evidence. Prepare context/release/manifest.json, runbook.md and client-admin-guide.md with exact code/config versions, real store/app identities, selected services, activation, variables by name, migration/import reconciliation, backup/rollback and monitoring owners. Verify real catalog mode, selected app/extension targets and durable session storage.

Distinguish ready-for-staging, staging-verified, ready-for-production and released. Make concrete any deployment/purchase/submission action needing authorization and reuse existing authorization. Do not deploy or incur new subscriptions merely because a skill was invoked. After authorized release run smoke plus selected service checks and record rollback triggers. Show clients where to edit content, media, design and rules in dashboards, with role/access and publish behavior. No routine handoff task should require source edits. Mark released only after post-deploy evidence; report remaining blockers honestly.

## Packaging and completion

Complexity: **complex**. Suggested supporting subfolders: **2–3 (up to 4 only when each has a concrete use)**. Apply the shared folder/worker guidance in WORKFLOW.md.

<!-- /platform -->
<!-- platform:wordpress -->
# WordPress release

Read [the shared harness contract](../../harness/CONTRACT.md) and [WordPress ownership and verification](../../harness/PLATFORM.md). All client inputs, outputs, evidence and state live under repository-root `context/`. Read `context/project.json`, `state/run.json` and `handoff.md`, then retrieve only the relevant inventory entries and source. Respect `AGENTS.md` and owning module instructions. Update state, evidence, questions and handoff after meaningful progress; workers return results to the sole state-writing coordinator.

Require integrated revision evidence, reviewed defects resolved, all selected services configured/activated and editability gates passed. Prepare `context/release-manifest.json` and runbook with source/plugin/runtime versions, domains, secrets variable names, import mapping, migrations, backup/restore, rollback triggers, monitoring and maintenance ownership. Replace demo catalog/payment/shipping behavior and inspect indexability/internal galleries.

Make deployment concrete and act only within actual authorization; marketplace recommendation does not authorize billing. Execute authorized staging/production steps and verify post-deploy web/service/mobile paths. Record deployment identity and actual outcomes, keeping ready_for_release separate from released. Give clients dashboard-based instructions for content, media, products, design and service settings; demonstrate edits without code access. Document plugin license/renewal/usage costs, update cadence, recovery and native signing/store ownership. Never mark unsupported or unverified PRD services complete.

Before handover, fill in `docs/completion-record.md` (one row per area: Result, Evidence, Remaining) from the release evidence, and walk the client through `docs/activation.md` for licences, hosting, gateways and agent setup they must own.

## Complexity budget

Complex step: normally 2–3 supporting subfolders; apply shared folder/worker guidance in WORKFLOW.md.
<!-- /platform -->

Execution protocol: read [workflow v2](../../harness/WORKFLOW.md) for exact output contracts and evidence commands. Use task-scoped slice history, preserve answers and immutable proof, and refresh current acceptance after integration.

Client design requirement: follow [DESIGN.md](../../harness/DESIGN.md).
Capture audience and product genre separately from evidence-based gender relevance;
justify brand choices beyond color and use real component parameters/tokens/slots.
Preserve the approved direction through implementation; review actual responsive
UI and states using the named evidence checks before delivery.

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself — the user reviews and commits.
Derive the message from files actually changed in this step:

```sh
git commit -m "ecom-release: <short imperative summary>"
```

Keep it to one line, imperative mood, skill-scoped. Mention the key changed paths just above the block when helpful.


## Generated output quality

Read [QUALITY.md](../../harness/QUALITY.md) for the executable output acceptance
contracts, evidence formats, platform-neutral rubric and current limitations.

Require current source-to-screen coverage, approved preflight, observed implementation and independent quality review in addition to existing real admin, commerce/provider and launch readiness. A score cannot waive a critical content/data/accessibility defect or manufacture approval. The harness does not certify a generation improvement until controlled repeated runs and blind comparisons have actually occurred.
