---
name: ecom-design
description: Create a responsive Shopify art direction and parametric page composition from client facts, moodboard and reusable components.
---

# ecom-design — Shopify

Read [shared execution rules](../../harness/CONTRACT.md) and [Shopify ownership and commands](../../harness/PLATFORM.md). All client inputs, outputs, context and evidence belong under repository-root `context/`. Read only the relevant records from `context/knowledge/` before opening source.

Visually inspect every supported `context/assets/moodboard/` image in bounded batches before choosing a direction. Write `context/design/reference-observations.json` using the harness schema/template: cover each image by exact repository-relative path and current SHA-256, with actual visual observations, intended inspiration/use, rights status and provenance. Empty moodboards may omit it or contain an explicit empty `images` array. Reference artwork is study material, not publishable material: do not copy, trace or embed its artwork, logo, photography, illustration or trade dress.

Select one primary art direction from audience/genre, catalog and requirements; never average the references into a generic reskin. Name the primary reference/rationale and use secondary references only for documented compatible gaps. Choose distinct composition, typography, imagery, density and motion decisions—not merely new colors—with concrete responsive and reduced-motion behavior. Combine these choices with approved brand assets and actual catalog imagery. Read context/knowledge component/section entries and source; choose reuse before extension before new implementation.

Write context/design/brief.md, tokens.json, page-map.json, component-map.json and state-matrix.md. Map each composition to real Hydrogen/React variants, props, slots and semantic tokens; do not invent API names or assume web props work in Expo native adapters. Cover all selected web/admin/mobile surfaces with responsive layouts, keyboard/touch use, zoom, long content and loading/empty/error/stock/variant states. Define client-editable typography, colors, spacing/density, images, labels, section order/visibility and merchandising through ecom-admin-model. Do not bake moodboard pixels or client copy into JSX/CSS. Tokens in files are design specifications, not a substitute for dashboard-editable runtime values. If the library cannot carry the direction, specify a bounded parametric extension rather than reverting to the starter look.

Before generating the full page set, produce concrete desktop and mobile hero previews plus representative product and collection grid previews using the selected real variants, slots, tokens and client imagery. Obtain dated human approval of those key compositions and the primary direction before generating every remaining page; record exceptions and reapproval after direction changes. Do not self-certify approval. Preserve unresolved choices and evidence with the design artifacts. Figma is optional unless requested.

## Packaging and completion

Complexity: **complex**. Suggested supporting subfolders: **2–3 (up to 4 only when each has a concrete use)**. Apply the shared folder/worker guidance in WORKFLOW.md.


Execution protocol: read [workflow v2](../../harness/WORKFLOW.md) for exact output contracts and evidence commands. Use task-scoped slice history, preserve answers and immutable proof, and refresh current acceptance after integration.

Client design requirement: follow [DESIGN.md](../../harness/DESIGN.md).
Capture audience and product genre separately from evidence-based gender relevance;
justify brand choices beyond color and use real component parameters/tokens/slots.
Preserve the approved direction through implementation; review actual responsive
UI and states using the named evidence checks before delivery.

## Assets and client-specific composition

Follow [THREE-INPUTS.md](../../harness/THREE-INPUTS.md) and compile
`context/design/build-readiness.json` plus `asset-plan.md` from the three inputs.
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

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself — the user reviews and commits.
Derive the message from files actually changed in this step:

```sh
git commit -m "ecom-design: <short imperative summary>"
```

Keep it to one line, imperative mood, skill-scoped. Mention the key changed paths just above the block when helpful.
