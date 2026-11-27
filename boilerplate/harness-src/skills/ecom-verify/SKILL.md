---
name: ecom-verify
<!-- platform:shopify -->
description: Verify Shopify customer journeys, selected services, responsive/native surfaces and dashboard-driven changes.
<!-- /platform -->
<!-- platform:wordpress -->
description: Verify complete WordPress journeys, selected services and three-layer editability evidence.
<!-- /platform -->
---

<!-- platform:shopify -->
# ecom-verify — Shopify

Read [shared execution rules](../../harness/CONTRACT.md) and [Shopify ownership and commands](../../harness/PLATFORM.md). All client inputs, outputs, context and evidence belong under repository-root `context/`. Read only the relevant records from `context/knowledge/` before opening source.

Create context/verification.json mapping each selected requirement to current evidence. Run applicable platform checks, then browser catalog/search -> product/variant -> cart -> test checkout -> persisted order and selected account/notification flows. Verify failure paths, stock, discounts, locale/currency, guest/authenticated isolation and provider callbacks where scoped.

Verify every selected non-commerce service through its real boundary: actual email arrival, CRM receipt, automation effect, consent/network behavior, webhook duplicate/retry, reporting, or other PRD criteria. For each editability binding require source/manifest review, integration mutation/readback and dashboard edit/publish/refresh/revert without deploy; cover brand tokens, media and layout as well as text. Include representative mobile/tablet/desktop and native device evidence when selected.

Store sanitized commands, screenshots, logs, versions and fingerprints in context/evidence. Distinguish passed/failed/blocked/skipped/not_applicable. Mock checkout cannot prove a real order; hidden external design-system skip cannot count as parity. Missing provider/device evidence blocks affected readiness.

## Packaging and completion

Complexity: **complex**. Suggested supporting subfolders: **2–3 (up to 4 only when each has a concrete use)**. Apply the shared folder/worker guidance in WORKFLOW.md.

<!-- /platform -->
<!-- platform:wordpress -->
# WordPress verify

Read [the shared harness contract](../../harness/CONTRACT.md) and [WordPress ownership and verification](../../harness/PLATFORM.md). All client inputs, outputs, evidence and state live under repository-root `context/`. Read `context/project.json`, `state/run.json` and `handoff.md`, then retrieve only the relevant inventory entries and source. Respect `AGENTS.md` and owning module instructions. Update state, evidence, questions and handoff after meaningful progress; workers return results to the sole state-writing coordinator.

Run applicable platform checks, then use the actual client development/staging runtime. Verify discovery/search -> variants -> cart -> shipping/tax/discount -> test checkout -> persisted order/account/notification. Cover selected negative/failure/authorization cases. For every noncommerce service, verify its actual boundary and provider outcome, including retries where required.

Execute all three editability layers: static source/config review, admin save/persist/reload with denied-role tests, and runtime propagation in fresh browser/mobile views without code rebuild. Include responsive breakpoints, accessibility, SEO/indexability, consent-before-analytics, performance/cache and native device paths according to scope. Capture sanitized screenshots/logs/records under `context/evidence/`.

Use `python3 .agents/harness/cli.py audit-editability --strict` as a mechanical gate, not proof that all literals were semantically classified. Produce requirement-to-evidence `context/verification.json` and report. Missing external credentials/device access is blocked, never passed. Local offline gateway orders do not establish production gateway behavior. Release requires all selected services and admin-editability evidence.

## Complexity budget

Complex step: normally 2–3 supporting subfolders; apply shared folder/worker guidance in WORKFLOW.md.
<!-- /platform -->

Execution protocol: read [workflow v2](../../harness/WORKFLOW.md) for exact output contracts and evidence commands. Use task-scoped slice history, preserve answers and immutable proof, and refresh current acceptance after integration.
Write `context/acceptance.json` listing every selected requirement, surface and service plus current task acceptance_evidence. Historical red logs remain at their original revision.

Client design requirement: follow [DESIGN.md](../../harness/DESIGN.md).
Capture audience and product genre separately from evidence-based gender relevance;
justify brand choices beyond color and use real component parameters/tokens/slots.
Preserve the approved direction through implementation; review actual responsive
UI and states using the named evidence checks before delivery.

## Launch input and final-media acceptance

Run `bun run harness:readiness --launch` as well as the existing evidence gates;
prototype targets and unresolved declared essentials cannot pass final acceptance.
Review completeness against all selected requirements: `blocks_launch: false` is
not a way to waive an essential. Recheck rendered crops, type, layouts and loading
behavior after replacing provisional media. The record validator establishes source
integrity and declared readiness only; inspect actual assets, approvals and provider
results before accepting their claims.

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself — the user reviews and commits.
Derive the message from files actually changed in this step:

```sh
git commit -m "ecom-verify: <short imperative summary>"
```

Keep it to one line, imperative mood, skill-scoped. Mention the key changed paths just above the block when helpful.


## Generated output quality

Read [QUALITY.md](../../harness/QUALITY.md) for the executable output acceptance
contracts, evidence formats, platform-neutral rubric and current limitations.

Run `bun run harness:quality --phase implementation` and `--phase review` as well as existing platform/editability/launch checks. Exercise exact route × viewport × state coverage, long/empty/error cases, filter reset/back, full rich content, product data/media projection, control geometry, computed fonts/contrast, keyboard/focus/zoom, crops and real admin propagation. Unit tests and screenshot hashes are separate from actual visual review; missing browser/provider evidence cannot become passed.

## Browser gates and performance budgets

Start verify only after `ecom-visual-qa` has produced a current signed capture, judge and
starter-similarity record for this candidate. Do not write visual scores yourself.
Then run the mobile Lighthouse CI budgets from
[packages/verify/lighthouserc.json](../../../packages/verify/lighthouserc.json) against the
built preview, covering the home page and at least one listing, product and cart route:

```sh
"${AGENCY_VERIFY_TOOLS:-$HOME/.cache/agency-verify}/node_modules/.bin/lhci" autorun \
  --config=packages/verify/lighthouserc.json --collect.url="$AGENCY_BASE_URL/" --collect.url="$AGENCY_BASE_URL/<listing>"
```

The budgets are: LCP 2.5 s or less, CLS 0.05 or less, TBT (the lab proxy for INP) 200 ms or
less, JavaScript 170 KB gzip or less, CSS 50 KB gzip or less, home-page images 1 MB or less.
A failed budget blocks verify. Fix the cause instead of raising the budget. Keep the
Lighthouse reports in `context/evidence/quality/lighthouse/`, and the axe JSON that
`capture.mjs` writes, as verification evidence.
