---
name: ecom-concept
<!-- platform:shopify -->
description: Build three distinct, art-directed Shopify concept directions as real home and PDP previews in the client theme, then record the owner's pick with a human approval.
<!-- /platform -->
<!-- platform:wordpress -->
description: Build three distinct, art-directed WordPress concept directions as real home and PDP previews in the client theme, then record the owner's pick with a human approval.
<!-- /platform -->
---

<!-- platform:shopify -->
# ecom-concept — Shopify
<!-- /platform -->
<!-- platform:wordpress -->
# ecom-concept — WordPress
<!-- /platform -->

Run after ecom-research, including its URL reference research and teardowns; `validate-concept` refuses to run without the teardowns. Run before [ecom-design](../ecom-design/SKILL.md). Client inputs, outputs and evidence live under repository-root `context/`.

## Reading list

Read this before anything else in this skill:

1. [Art direction](../../harness/ART-DIRECTION.md) — the positive quality bar, the definition of bold, the generic anti-patterns and the signature system each direction must commit to. Read it first.

Then open (view) the twelve exemplar images with your image-viewing tool before drafting any direction: `python3 .agents/harness/exemplars.py` prints their paths (`.agents/harness/exemplars/` in a client repo). Use the annotated signature moves you see in them, not just the prose in ART-DIRECTION.md section 2, and name the exemplar each direction builds on.

Appendix — enforced by validators; consult only when a validator fails or you need an exact field, schema or command. Every other harness link in this skill points into this list:

- [CONTRACT.md](../../harness/CONTRACT.md) — shared execution rules, context folder, evidence
- [PLATFORM.md](../../harness/PLATFORM.md) — platform ownership and checks
- [REFERENCE-RESEARCH.md](../../harness/REFERENCE-RESEARCH.md) — the research teardowns the directions translate
- [WORKFLOW.md](../../harness/WORKFLOW.md) — milestones, folder/worker guidance
- [ecom-design](../ecom-design/SKILL.md) — the next stage, which promotes the picked direction

## Goal

Give the owner three genuinely different, industry-specific directions, all inside the
style family named on the first line of the research category conventions, to choose
from, rendered as running code in the client theme, not as moodboards or JSON.
Each direction is a real **home** and **PDP** preview, built as switchable
<!-- platform:shopify -->
variants under `apps/storefront/app/design-preview/directions/`: each direction has its own preview entry (`<id>.ts`) and its own hero and product-card composition components (`<id>/Hero.tsx`, `<id>/ProductCard.tsx`), not token overrides on shared components, so `/design-preview?direction=<id>&page=home` and `&page=pdp` render each one.
<!-- /platform -->
<!-- platform:wordpress -->
variants: each direction has its own stylesheet (`assets/design-preview-<id>.css`, scoped to `body.design-direction-<id>`) and its own hero and card patterns (`patterns/design-preview-<id>-hero.php`, `patterns/design-preview-<id>-card.php`), not token overrides on shared patterns, so the private preview page renders each one with `?design-direction=<id>`.
<!-- /platform -->

## Each direction names its signature system

Record all seven axes in `context/design/concept.json` (schema
`.agents/harness/schemas/concept.schema.json`, worked example
`.agents/harness/templates/concept.example.json`):

- `display_face` — the display typeface and its role (licensed or system basis)
- `palette_roles` — at least canvas, ink and action roles
- `shape_language` — radii, cuts, curves, dividers
- `motif` — the recurring graphic device
- `card_treatment` — how product and collection cards are framed
- `hero_scene` — what the hero stages and how
- `imagery_treatment` — crop, light, colour grade, cutout versus scene

Every pair of directions must differ on at least 4 of the 7 axes; the validator
refuses near-duplicates and palette swaps. Derive each direction from the audience
jobs, catalog, guidelines and reference principles; translate references, never
copy their artwork, layouts or trade dress. Use sample media only where approved
catalog media is missing, and label it as sample.

## Pick and approval

1. Build the three variants. List each direction's own preview-layer files in
   `directions[].preview.files` and its hero and card composition sources in
   `directions[].preview.compositions` (`role` `hero` / `card`). The validator refuses a
   file shared between directions, a preview file outside the design-preview layer and a
   hash that does not match the file on disk. Then run
   `python3 .agents/harness/cli.py stamp-design` (it refreshes those hashes until a
   pick is approved).
<!-- platform:shopify -->
2. Run the storefront (`bun run dev`) and open `/design-preview?direction=<id>&page=home|pdp` for each direction at mobile and desktop widths and present them to
<!-- /platform -->
<!-- platform:wordpress -->
2. Create the private page with `bun run wp -- agency-theme design-preview` and open it as an editor with `?design-direction=<id>` for each direction at mobile and desktop widths and present them to
<!-- /platform -->
   the owner side by side.
3. When the owner names a pick, set `selection.direction_id` and their `rationale`
   in `concept.json`, rerun `stamp-design` and **stop and ask the owner** to run the
   `concept_approval_command` it prints:
   `python3 .agents/harness/cli.py approve --reviewer <principal> --key <their ssh key> --subject-hash <concept_approval_subject> --out context/evidence/concept-approval.json`.
   It signs the record with their key pinned in `.agents/harness/approvers.allowed_signers`.
   Then set `selection.approval` to that record's path and SHA-256. Never write or
   edit the approval record yourself.
4. Run `python3 .agents/harness/cli.py validate-concept`.
5. Hand over to ecom-design: set `design.direction.concept_id` in
   `design-record.json` to the picked id, promote the chosen direction into the
   real theme/signature layer, and archive the losing variants: set `archived: true`
   on each losing direction in `concept.json` (its hashes stay recorded, so the
   approval still covers it), then remove its preview and composition files.

## Packaging and completion

Complexity: **complex**. Suggested supporting subfolders: **1–2**. Folder/worker guidance: see [WORKFLOW.md](../../harness/WORKFLOW.md) (appendix) when needed.

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself; the user reviews and commits.

```sh
git commit -m "ecom-concept: <short imperative summary>"
```
