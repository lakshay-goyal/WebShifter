---
name: ecom-design
<!-- platform:shopify -->
description: Create a responsive Shopify art direction and parametric page composition from client facts, moodboard and reusable components.
<!-- /platform -->
<!-- platform:wordpress -->
description: Create responsive WordPress art direction and parametric page compositions from client facts, moodboard and reusable block components.
<!-- /platform -->
---

<!-- platform:shopify -->
# ecom-design — Shopify
<!-- /platform -->
<!-- platform:wordpress -->
# WordPress design
<!-- /platform -->

## Reading list

Read these two documents before anything else in this skill:

1. [Art direction](../../harness/ART-DIRECTION.md) — the positive quality bar: annotated exemplars, the definition of bold, the generic anti-patterns and the required signature system. Read it first.
2. [Design brief](../../harness/DESIGN-BRIEF.md) — the quality bar, visual targets, page types, what failing looks like and the essential workflow.

Then open (view) the twelve exemplar images with your image-viewing tool before drafting or refining the direction: `python3 .agents/harness/exemplars.py` prints their paths (`.agents/harness/exemplars/` in a client repo). Use the annotated signature moves you see in them, not just the prose.

Appendix — enforced by validators; consult only when a validator fails or you need an exact field, schema or command. Every other harness link in this skill points into this list:

- [CONTRACT.md](../../harness/CONTRACT.md) — context folder, scope, editability, evidence
- [PLATFORM.md](../../harness/PLATFORM.md) — platform ownership and checks
- [WORKFLOW.md](../../harness/WORKFLOW.md) — milestones, evidence protocol, output contracts
- [DESIGN.md](../../harness/DESIGN.md) — design artifacts and approval (`harness:design`)
- [THREE-INPUTS.md](../../harness/THREE-INPUTS.md) — asset plan and build readiness (`harness:readiness`)
- [REFERENCE-RESEARCH.md](../../harness/REFERENCE-RESEARCH.md) — URL research records
- [QUALITY.md](../../harness/QUALITY.md) — quality plan, observations and review (`harness:quality`)
- [ecom-research](../ecom-research/SKILL.md), [ecom-concept](../ecom-concept/SKILL.md) and [ecom-assets](../ecom-assets/SKILL.md) — the stages before and after this one

<!-- platform:shopify -->
All client inputs, outputs, context and evidence belong under repository-root `context/`. Read only the relevant records from `context/knowledge/` before opening source. Shared rules and Shopify commands: see [CONTRACT.md](../../harness/CONTRACT.md) and [PLATFORM.md](../../harness/PLATFORM.md) when a check fails.
<!-- /platform -->
<!-- platform:wordpress -->
All client inputs, outputs, evidence and state live under repository-root `context/`. Read `context/project.json`, `state/run.json` and `handoff.md`, then retrieve only the relevant inventory entries and source. Respect `AGENTS.md` and owning module instructions; workers return results to the sole state-writing coordinator. Shared rules and WordPress commands: see [CONTRACT.md](../../harness/CONTRACT.md) and [PLATFORM.md](../../harness/PLATFORM.md) when a check fails.
<!-- /platform -->

## Inputs this stage builds on

- The direction the owner picked in [ecom-concept](../ecom-concept/SKILL.md) (`context/design/concept.json`).
- The [ecom-research](../ecom-research/SKILL.md) outputs in `context/research/` and their teardowns in `context/design/reference-observations.json`. `bun run harness:research` must pass; the design checkpoint enforces it. When a brand sprint exists, design from its proposal, never from a neutral fallback palette or type. If references changed, rerun research and teardowns there (see [REFERENCE-RESEARCH.md](../../harness/REFERENCE-RESEARCH.md) when a validator fails). A blocked site fails design until it is captured (`--headed`) or the owner approves a waiver (`research_waivers.<site_id>` in `approvals.json`); never invent a crawl or a waiver.

A bold trait (saturated colour blocking, oversized display type, organic dividers) is a treatment to adopt, not trade dress to avoid. Truth guardrails limit content, never visual boldness.

## Design in theme code, then stamp (required for approval)

<!-- platform:shopify -->
The deliverable is theme code, not paperwork. Build the picked direction as the **signature layer** in `apps/storefront/app/signature/` (fonts and static art in `apps/storefront/public/signature/`), `app/components/`, `app/tokens.css`/`app.css` and `packages/design-tokens/tokens.json`: display face, palette roles, shape language, motif, card treatment, hero scene and imagery treatment.

Render it through the `/design-preview` route (`apps/storefront/app/routes/design-preview.tsx` + `app/design-preview/`, always noindex). It is on by default only under `bun run dev`; every production build, including `bun run preview` and an Oxygen staging deploy, returns 404 unless `DESIGN_PREVIEW=1` is set (`app/design-preview/guard.ts`). Key previews, desktop and mobile, before any remaining page: hero, collection grid, product cards, PDP above the fold, cart summary and the signature scene, using real variants, slots, tokens and client imagery.

Record the system in the merged `context/design/design-record.json` (sections `design`, `quality_plan`, `readiness`; template `.agents/harness/templates/design-record.example.json`): `signature_system` with at least five concrete choices, and every signature region's component as `region: "signature"` (approach `custom` or `extend`). Signature sources must exist at approval; they cannot stay planned. Keep `context/design/brief.md`, `tokens.json`, `page-map.json`, `component-map.json` and `state-matrix.md` short; they index the theme code. Map each composition to real Hydrogen/React variants, props, slots and semantic tokens; do not invent API names or assume web props work in Expo native adapters.
<!-- /platform -->
<!-- platform:wordpress -->
The deliverable is theme code, not paperwork. Build the picked direction as the **signature layer** in `wordpress/themes/<theme>/` (theme.json, style.css, parts, templates, patterns, assets, and `signature/` with `signature.css` and `signature.php`, which load automatically): display face, palette roles, shape language, motif, card treatment, hero scene and imagery treatment.

Render it through the `design-preview` pattern category (`patterns/design-preview-*.php`, `inc/design-preview.php`, `assets/design-preview.css`) on the private page created by `bun run wp -- agency-theme design-preview` (editors only, always noindex, in any environment). Key previews, desktop and mobile, before any remaining page: hero, collection, product cards, PDP above the fold and the signature scene, using real block variations, attributes, slots, tokens and client imagery. Unlike Shopify's preview there is no cart-summary pattern: Woo cart and checkout stay native, so review the cart on the real cart page with the theme applied and record it with the previews.

Record the system in the merged `context/design/design-record.json` (sections `design`, `quality_plan`, `readiness`; template `.agents/harness/templates/design-record.example.json`): `signature_system` with at least five concrete choices, and every signature region's component as `region: "signature"` (approach `custom` or `extend`). Signature sources must exist at approval; they cannot stay planned. Keep `context/design/brief.md`, `tokens.json`, `page-map.json`, `component-map.json` and `state-matrix.md` short; they index the theme code. Compose `agency-ui/*` and live `agency-storefront/*` blocks; preserve native Woo cart/checkout. Map compositions to actual block variations, attributes, PHP/template slots, block supports and semantic tokens; do not invent controls or copy React prop names into WordPress adapters. Generate client token fragments with packages/design-tokens and pass them explicitly via `--tokens` to apply-theme.mjs; inspect actual Site Editor overrides. Routine content or palette edits must never need a code deployment.
<!-- /platform -->

Run `bun run harness:design`, `bun run harness:readiness` and `bun run harness:quality:plan` and fix what they report. Then run `python3 .agents/harness/cli.py stamp-design` (add `--migrate` once if the client still has the deprecated client-design/quality-plan/build-readiness files; rerun with `--refresh-readiness` after re-reviewing any stale readiness sources it notes). It computes every hash and prints the approval command; never hand-author hashes.

<!-- platform:shopify -->
Run `bun run dev`, open `/design-preview?direction=<id>&page=home|pdp`, show it to the owner, then **stop and ask the owner to approve**. The owner, not the agent, sets `"design": true` in `approvals.json` at the client repo root; the agency CLI then writes `context/evidence/quality/design-approval.json`. Never edit `approvals.json` or an approval record. Approval is refused while the theme is identical to the boilerplate, while only preview files changed, or when the stamp is stale; a changed signature layer needs a new stamp and approval.
<!-- /platform -->
<!-- platform:wordpress -->
Create the private page with `bun run wp -- agency-theme design-preview`, open it as an editor with `?design-direction=<id>`, show it to the owner, then **stop and ask the owner to approve**. The owner, not the agent, sets `"design": true` in `approvals.json` at the client repo root; the agency CLI then writes `context/evidence/quality/design-approval.json`. Never edit `approvals.json` or an approval record. Approval is refused while the theme is identical to the boilerplate, while only preview files changed, or when the stamp is stale; a changed signature layer needs a new stamp and approval.
<!-- /platform -->

## Client theme ownership

<!-- platform:shopify -->
This stage owns `apps/storefront/app/tokens.css`, `app.css`, `components/sections/` and the per-client signature layer. Declare the signature layer `agency_owned` in editability.json. Merchant-editable copy, images, labels, a small palette, section order/visibility and merchandising go through ecom-admin-model; display type, motifs, shape language and signature sections are agency-owned. Do not bake moodboard pixels or client copy into JSX/CSS. If the library cannot carry the direction, specify a bounded parametric extension rather than reverting to the starter look.
<!-- /platform -->
<!-- platform:wordpress -->
This stage owns the client theme `wordpress/themes/<theme>/`, including its per-client signature layer `signature/`. Declare the signature layer `agency_owned` in editability.json. Merchant-editable copy, media, section order/visibility and small-palette controls go through ecom-admin-model (Site Editor or custom inspector/settings UI); display type, motifs, shape language and signature sections are agency-owned. Do not bake moodboard pixels or client copy into templates or CSS. If the library cannot carry the direction, specify a bounded parametric extension rather than reverting to the starter look.
<!-- /platform -->

## Assets and readiness

Fill the `readiness` section of the design record and `asset-plan.md` from the three inputs and report the launch blockers `bun run harness:readiness` prints (field rules: [THREE-INPUTS.md](../../harness/THREE-INPUTS.md), when it fails). Missing media is a dependency, never a reason for a quieter design: build the full signature composition with dimensionally correct placeholders and list the final-media review. Provisional or generated status is review metadata (asset plan, alt context, admin media metadata), never a visible caption. After approval, hand the imagery signature (colour fields, plinths, crop, scene style, treatment) to [ecom-assets](../ecom-assets/SKILL.md) before implementation.

Fill the `quality_plan` section before full-page generation (rules and evidence formats: [QUALITY.md](../../harness/QUALITY.md), when `harness:quality:plan` fails). For a redesign prompted by a benchmark or user correction, map each reported defect to a route, viewport and observable check first; a palette change alone does not close alignment, density, filtering or purchase-flow findings.

<!-- platform:shopify -->
## Packaging and completion

Complexity: **complex**. Suggested supporting subfolders: **2–3 (up to 4 only when each has a concrete use)**. Folder/worker guidance and exact output contracts: see [WORKFLOW.md](../../harness/WORKFLOW.md) when a checkpoint fails.
<!-- /platform -->
<!-- platform:wordpress -->
## Complexity budget

Complex step: normally 2–3 supporting subfolders. Folder/worker guidance and exact output contracts: see [WORKFLOW.md](../../harness/WORKFLOW.md) when a checkpoint fails.
<!-- /platform -->

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself — the user reviews and commits.
Derive the message from files actually changed in this step:

```sh
git commit -m "ecom-design: <short imperative summary>"
```

Keep it to one line, imperative mood, skill-scoped. Mention the key changed paths just above the block when helpful.
