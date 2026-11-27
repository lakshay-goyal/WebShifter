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

Appendix — enforced by validators; consult only when a validator fails or you need an exact field, schema or command. Every other harness link in this skill points into this list:

- [CONTRACT.md](../../harness/CONTRACT.md) — context folder, scope, editability, evidence
- [PLATFORM.md](../../harness/PLATFORM.md) — platform ownership and checks
- [WORKFLOW.md](../../harness/WORKFLOW.md) — milestones, evidence protocol, output contracts
- [DESIGN.md](../../harness/DESIGN.md) — design artifacts and approval (`harness:design`)
- [THREE-INPUTS.md](../../harness/THREE-INPUTS.md) — asset plan and build readiness (`harness:readiness`)
- [REFERENCE-RESEARCH.md](../../harness/REFERENCE-RESEARCH.md) — URL research records
- [QUALITY.md](../../harness/QUALITY.md) — quality plan, observations and review (`harness:quality`)
- [ecom-concept](../ecom-concept/SKILL.md) and [ecom-assets](../ecom-assets/SKILL.md) — the stages immediately before and after this one

<!-- platform:shopify -->
Read [shared execution rules](../../harness/CONTRACT.md) and [Shopify ownership and commands](../../harness/PLATFORM.md). All client inputs, outputs, context and evidence belong under repository-root `context/`. Read only the relevant records from `context/knowledge/` before opening source.
<!-- /platform -->
<!-- platform:wordpress -->
Read [the shared harness contract](../../harness/CONTRACT.md) and [WordPress ownership and verification](../../harness/PLATFORM.md). All client inputs, outputs, evidence and state live under repository-root `context/`. Read `context/project.json`, `state/run.json` and `handoff.md`, then retrieve only the relevant inventory entries and source. Respect `AGENTS.md` and owning module instructions. Update state, evidence, questions and handoff after meaningful progress; workers return results to the sole state-writing coordinator.
<!-- /platform -->

**Start with [art direction](../../harness/ART-DIRECTION.md)**, the first design
document to read, before URL research and DESIGN.md. It annotates twelve reference
exemplars, defines bold as checkable traits, lists the generic anti-patterns that fail,
and gives the industry feel per page type. Commit a signature system of at least five
concrete choices (display face, palette roles, shape language, recurring motif, card
treatment, hero scene, imagery, motion) and record it as `signature_system` in
the design record (`context/design/design-record.json`); `bun run harness:design` rejects adjectives and
placeholders. Truth guardrails limit content, never visual boldness.

Start from [ecom-research](../ecom-research/SKILL.md) outputs in `context/research/`
(company, competitors, category conventions, brand sprint). `bun run harness:research`
must pass, and the design checkpoint enforces it. When a brand sprint exists, design
from its proposal. Do not fall back to a neutral palette or type. ecom-research
already ran [URL reference research](../../harness/REFERENCE-RESEARCH.md) and its
teardowns; rerun them there if references changed. A blocked site fails design until
it is captured (`--headed`) or the owner signs a waiver (`cli.py approve --waiver`);
never invent a crawl or a waiver. Derive the client's design from them. The teardowns in
`reference-observations.json` (schema version 2, DESIGN.md "Reference teardown")
cover every moodboard image and the pages REFERENCE-RESEARCH.md step 6 requires:
section inventory, grid, type specimen, palette clusters, motifs, dividers, card
and imagery treatment, at least three signature moves, at least two carry-overs
rebuilt with client assets, and a component mapping. Research captures stay outside
the input moodboard. Never copy third-party logos, artwork, photography, copy, code
or one brand's whole trade-dress combination; do carry over its structure,
composition, type role/scale, density, shape language, motion and imagery treatment.
A bold trait (saturated colour blocking, oversized display type, organic dividers)
is a treatment to adopt, not trade dress to avoid.

## Design in theme code, then stamp (required for approval)

The deliverable of this stage is client theme code, not paperwork. Start from the
direction the owner picked in [ecom-concept](../ecom-concept/SKILL.md). Build the
<!-- platform:shopify -->
**signature layer** in `apps/storefront/app/signature/`, `app/components/`, `app/tokens.css`/`app.css` and `packages/design-tokens/tokens.json`: display face, palette roles, shape language,
<!-- /platform -->
<!-- platform:wordpress -->
**signature layer** in `wordpress/themes/<theme>/` (theme.json, style.css, parts, templates, patterns, assets): display face, palette roles, shape language,
<!-- /platform -->
motif, card treatment, hero scene and imagery treatment. Render it through
<!-- platform:shopify -->
the `/design-preview` route (`apps/storefront/app/routes/design-preview.tsx` + `app/design-preview/`; dev/preview only, 404 in production unless `DESIGN_PREVIEW=1`, always noindex). Mark every signature region's component `region: "signature"` (approach `custom` or `extend`) in the merged
<!-- /platform -->
<!-- platform:wordpress -->
the `design-preview` pattern category (`patterns/design-preview-*.php`, `inc/design-preview.php`, `assets/design-preview.css`) rendered on the private page created by `bun run wp -- agency-theme design-preview` (always noindex). Mark every signature region's component `region: "signature"` (approach `custom` or `extend`) in the merged
<!-- /platform -->
`context/design/design-record.json` (sections `design`, `quality_plan`,
`readiness`; template `.agents/harness/templates/design-record.example.json`).
Signature sources must exist at approval; they cannot stay planned.

Then run `python3 .agents/harness/cli.py stamp-design` (add `--migrate` once if
the client still has the deprecated client-design/quality-plan/build-readiness
files). The CLI computes every source hash, the theme file diff against the
boilerplate baseline, the preview file list and freshness fields, and prints the
design-approval command. Do not hand-author hashes. It reports stale readiness
<!-- platform:shopify -->
source hashes as notes; re-review those sources, then rerun with `--refresh-readiness`. Run the storefront (`bun run dev`) and open `/design-preview?direction=<id>&page=home|pdp`, show it to the owner,
<!-- /platform -->
<!-- platform:wordpress -->
source hashes as notes; re-review those sources, then rerun with `--refresh-readiness`. Create the private page with `bun run wp -- agency-theme design-preview` and open it as an editor with `?design-direction=<id>`, show it to the owner,
<!-- /platform -->
then **stop and ask the owner to approve**. The owner, not the agent, runs
`python3 .agents/harness/cli.py approve --design --reviewer <principal> --key <their ssh key>`.
It signs `context/evidence/quality/design-approval.json` and its `.sig` with a key pinned
in `.agents/harness/approvers.allowed_signers`. Never write or edit an approval record.
Approval is refused while the theme is identical to the boilerplate, while only preview
files changed, or when the stamp is stale; restamping a changed signature layer needs a
new approval.

<!-- platform:shopify -->
Select one primary art direction from audience/genre, catalog and requirements; never average the references into a generic reskin. Name the primary reference/rationale and use secondary references only for documented compatible gaps. Choose distinct composition, typography, imagery, density and motion decisions—not merely new colors—with concrete responsive and reduced-motion behavior. Combine these choices with approved brand assets and actual catalog imagery. Read context/knowledge component/section entries and source. Reuse or configure utility regions; design signature regions as custom or extend work in the signature layer (DESIGN.md, "Signature system").

Keep context/design/brief.md, tokens.json, page-map.json, component-map.json and state-matrix.md short; they index the theme code, they do not replace it. Map each composition to real Hydrogen/React variants, props, slots and semantic tokens; do not invent API names or assume web props work in Expo native adapters. Cover all selected web/admin/mobile surfaces with responsive layouts, keyboard/touch use, zoom, long content and loading/empty/error/stock/variant states. Define merchant-editable copy, images, labels, a small palette, section order/visibility and merchandising through ecom-admin-model; display type, motifs, shape language and signature sections are agency-owned. Do not bake moodboard pixels or client copy into JSX/CSS. Tokens in files are design specifications, not a substitute for dashboard-editable runtime values. If the library cannot carry the direction, specify a bounded parametric extension rather than reverting to the starter look.

Before generating the full page set, render concrete desktop and mobile hero, collection grid, product cards, PDP above-the-fold and cart summary in `/design-preview` using the selected real variants, slots, tokens and client imagery. Obtain the owner's signed approval (`cli.py approve --design`, run by the owner) of those key compositions and the primary direction before generating every remaining page; record exceptions and reapproval after direction changes. Do not self-certify approval. Preserve unresolved choices and evidence with the design artifacts. Figma is optional unless requested.
<!-- /platform -->
<!-- platform:wordpress -->
Select one primary art direction from PRD audience/genre, actual product assets and requirements; never average the references into a generic reskin. Name the primary reference/rationale and use secondary references only for documented compatible gaps. Choose distinct composition, typography, imagery, density and motion decisions—not merely new colors—with concrete responsive and reduced-motion behavior. Keep `context/design/brief.md`, `tokens.json`, `page-map.json`, `component-map.json` and `state-matrix.md` short; they index the theme code, they do not replace it.

Retrieve matching component and section entries from the generated registry before inspecting owning code. Compose `agency-ui/*` and live `agency-storefront/*` blocks; preserve native Woo cart/checkout. Map compositions to actual block variations, attributes, PHP/template slots, block supports and semantic tokens; do not invent controls or copy React prop names into WordPress adapters. Define mobile/tablet/desktop layouts, fluid text/image behavior, keyboard/touch interactions and loading/empty/error/validation/out-of-stock states. Identify merchant-editable copy, media, section order/visibility and small-palette controls through Site Editor or custom inspector/settings UI; display type, motifs, shape language and signature sections are agency-owned. If existing parameters cannot carry the primary direction, specify a bounded parametric module/theme extension instead of reverting to a generic starter composition.

Generate client token fragments with packages/design-tokens, pass the client fragment explicitly via --tokens to apply-theme.mjs, and inspect actual Site Editor overrides. Static tokens are defaults; client-editable changes must persist and propagate at runtime. A redesign cannot require a code deployment for routine content or palette edits.

Before generating the full page set, render concrete desktop and mobile hero, collection, product card and PDP above-the-fold compositions through the `design-preview` patterns using the selected real variations, attributes, slots, tokens and client imagery. Obtain the owner's signed approval (`cli.py approve --design`, run by the owner) of those key compositions and the primary direction before generating every remaining page; record exceptions and reapproval after direction changes. Do not self-certify approval. Use Figma when requested, with review status recorded.
<!-- /platform -->

## Client theme ownership

<!-- platform:shopify -->
This stage owns the client storefront's theme and style layer: `apps/storefront/app/tokens.css`, `app.css`, `components/sections/` and the per-client signature layer `apps/storefront/app/signature/` (fonts and static art in `apps/storefront/public/signature/`). The default starter composition is a failing outcome; specify the signature system and declare it `agency_owned` in editability.json.

## Packaging and completion

Complexity: **complex**. Suggested supporting subfolders: **2–3 (up to 4 only when each has a concrete use)**. Apply the shared folder/worker guidance in WORKFLOW.md.

<!-- /platform -->
<!-- platform:wordpress -->
This stage owns the client theme `wordpress/themes/<theme>/`, including its per-client signature layer `signature/` (`signature.css` and `signature.php` load automatically). The default starter composition is a failing outcome; specify the signature system, map signature regions as custom or extend, and declare the layer `agency_owned` in editability.json.

## Complexity budget

Complex step: normally 2–3 supporting subfolders; apply shared folder/worker guidance in WORKFLOW.md.
<!-- /platform -->

Execution protocol: read [workflow v2](../../harness/WORKFLOW.md) for exact output contracts and evidence commands. Use task-scoped slice history, preserve answers and immutable proof, and refresh current acceptance after integration.

Client design requirement: follow [DESIGN.md](../../harness/DESIGN.md).
Capture audience and product genre separately from evidence-based gender relevance;
justify brand choices beyond color and use real component parameters/tokens/slots.
Preserve the approved direction through implementation; review actual responsive
UI and states using the named evidence checks before delivery.

## Assets and client-specific composition

Follow [THREE-INPUTS.md](../../harness/THREE-INPUTS.md) and fill the
`readiness` section of `context/design/design-record.json` plus `asset-plan.md` from the three inputs.
Run `bun run harness:readiness` and report its launch blockers. Missing media permits
labeled structural previews; it does not establish final art direction fidelity.
Specify original scene layers, mobile crops, font licenses, product truth, generation
permission and a production owner per asset. Generate authorized decorative assets
only with available tools; record unavailable dependencies. Use the guidelines'
customer task to choose hierarchy, type, rhythm and imagery; recipes are candidates,
not niche presets. Map unsupported signature work to bounded custom compositions
and real admin fields. Include a representative PDP/purchase state and signature
scene alongside the required hero/grid previews; identify provisional media and
required final-media review. Never invent photos, product details or client approval.
Provisional or generated status is review metadata: record it in the asset plan, alt
context or admin media metadata, never as a visible caption on the page or preview. After
approval, hand the imagery signature (colour fields, plinths, crop, room-scene style,
treatment) to [ecom-assets](../ecom-assets/SKILL.md) to regenerate merchandising imagery
before implementation.

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself — the user reviews and commits.
Derive the message from files actually changed in this step:

```sh
git commit -m "ecom-design: <short imperative summary>"
```

Keep it to one line, imperative mood, skill-scoped. Mention the key changed paths just above the block when helpful.


## Generated output quality

Read [QUALITY.md](../../harness/QUALITY.md) for the executable output acceptance
contracts, evidence formats, platform-neutral rubric and current limitations.

Fill the `quality_plan` section of context/design/design-record.json before full-page generation (stamp-design refreshes its hashes): industry/audience-driven semantic colors, font roles/license/language/fallback plan, spacing/control sizes, image roles/crops, source-backed reference principles, exact route anatomy/content/state assertions and valid parameter contracts. Render actual mobile/desktop composition sheets using real content and media. Run `bun run harness:quality:plan`. A passed design checkpoint requires real dated human approval of the exact plan/previews; authorized reversible prototype work can continue with approval visibly pending.

For a redesign prompted by an existing benchmark or user correction, first map each
reported defect to a route, viewport and observable acceptance check. Measure the
current screen, then decide whether the cause is data, composition, interaction,
media framing or styling. Preserve the client's requested scope; a palette change
alone does not close alignment, density, filtering or purchase-flow findings.
