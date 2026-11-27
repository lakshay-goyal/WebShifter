---
name: ecom-review
<!-- platform:shopify -->
description: Independently review Shopify changes, service coverage and client-admin editability.
<!-- /platform -->
<!-- platform:wordpress -->
description: Independently review all selected WordPress services and client-editability guarantees.
<!-- /platform -->
---

<!-- platform:shopify -->
# ecom-review — Shopify

Read [shared execution rules](../../harness/CONTRACT.md) and [Shopify ownership and commands](../../harness/PLATFORM.md). All client inputs, outputs, context and evidence belong under repository-root `context/`. Read only the relevant records from `context/knowledge/` before opening source.

Compare integrated changes against requirement IDs, PRD service coverage, design states, marketplace decision and tests. Review actual source rather than trusting implementation summaries. Check reused components, client literal leakage, persistence/readers, authorization, Shopify session boundaries, API versions, GraphQL/userErrors, money/markets/stock, caching and retry behavior as applicable.

Review all three editability layers and assert no requirement relies on editing source, .env or local JSON for routine client content/design changes. Protocol constants, validated engineering defaults and fixtures need explicit classification; do not mechanically ban every string/number. Inspect selected extensions/services/mobile separately from storefront UI.

Write context/review.md with severity, file/evidence, requirement and fix. Return defects to failing regression tests and re-review after fixes. Reviewer should not silently rewrite implementation. A build pass cannot waive unsupported service, activation or dashboard-editability gaps.

## Packaging and completion

Complexity: **complex**. Suggested supporting subfolders: **2–3 (up to 4 only when each has a concrete use)**. Apply the shared folder/worker guidance in WORKFLOW.md.

<!-- /platform -->
<!-- platform:wordpress -->
# WordPress review

Read [the shared harness contract](../../harness/CONTRACT.md) and [WordPress ownership and verification](../../harness/PLATFORM.md). All client inputs, outputs, evidence and state live under repository-root `context/`. Read `context/project.json`, `state/run.json` and `handoff.md`, then retrieve only the relevant inventory entries and source. Respect `AGENTS.md` and owning module instructions. Update state, evidence, questions and handoff after meaningful progress; workers return results to the sole state-writing coordinator.

Review the integrated diff against requirements, tests, marketplace decisions and editability map. Check component reuse, native Woo contracts, permissions/sanitization, secrets, session/cache isolation, pricing/variants, retry/idempotency and plugin compatibility where applicable. Review noncommerce and native app deliverables equally.

Look for hardcoded client copy/assets/brand/business values, config that clients cannot edit, admin controls without readers, visual-only mocked success and tests that bypass real boundaries. Check responsive and accessibility states and documented design-constant exceptions. Record severity, file/evidence, affected requirement and actionable fixes in `context/review.md`. Return defects to failing regression tests and re-review fixes. No unresolved release-blocking issue can be hidden by a passed state.

## Complexity budget

Complex step: normally 2–3 supporting subfolders; apply shared folder/worker guidance in WORKFLOW.md.
<!-- /platform -->

Execution protocol: read [workflow v2](../../harness/WORKFLOW.md) for exact output contracts and evidence commands. Use task-scoped slice history, preserve answers and immutable proof, and refresh current acceptance after integration.
Write machine-readable `context/review.json` with reviewer identity, independence and finding severity/status alongside the narrative review. Unresolved blocking findings prevent acceptance.

Client design requirement: follow [DESIGN.md](../../harness/DESIGN.md).
Capture audience and product genre separately from evidence-based gender relevance;
justify brand choices beyond color and use real component parameters/tokens/slots.
Preserve the approved direction through implementation; review actual responsive
UI and states using the named evidence checks before delivery.

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself — the user reviews and commits.
Derive the message from files actually changed in this step:

```sh
git commit -m "ecom-review: <short imperative summary>"
```

Keep it to one line, imperative mood, skill-scoped. Mention the key changed paths just above the block when helpful.


## Generated output quality

Read [QUALITY.md](../../harness/QUALITY.md) for the executable output acceptance
contracts, evidence formats, platform-neutral rubric and current limitations.

Independently compare rendered pages with source data, actual references and the client preflight. Audit every withheld/excluded disposition for justification. Score applicable categories using QUALITY.md and bind the review to current plan/source/input/observation hashes. A generator checklist or invented reviewer identity is not independent acceptance. Explicitly inspect useful content, generic filler, full-body articles, product details/media, typography, spacing, facets, mobile context and fixture/live parity. Leave genuine reviewer or browser evidence pending when unavailable.

For corrective passes, compare every claimed fix with the original benchmark and
current browser evidence. Check first useful content position, filter and sort
visibility, product information order, image/frame geometry, cart continuity and
checkout truth where those tasks apply. Flag unexplained CSS override growth and
prototype/live divergence. Mark unsupported claims pending rather than passing a
visual revision from screenshots of only one route.
