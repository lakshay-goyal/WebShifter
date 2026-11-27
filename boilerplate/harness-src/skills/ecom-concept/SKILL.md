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

Read [shared execution rules](../../harness/CONTRACT.md) and [platform ownership](../../harness/PLATFORM.md). Run after URL reference research (see [REFERENCE-RESEARCH.md](../../harness/REFERENCE-RESEARCH.md)) and before [ecom-design](../ecom-design/SKILL.md). Client inputs, outputs and evidence live under repository-root `context/`.

## Goal

Give the owner three genuinely different, industry-specific directions to choose
from, rendered as running code in the client theme, not as moodboards or JSON.
Each direction is a real **home** and **PDP** preview, built as switchable
<!-- platform:shopify -->
variants: entries in `apps/storefront/app/design-preview/directions.ts` (token overrides + `className` hooks) so `/design-preview?direction=<id>&page=home` and `&page=pdp` render each one.
<!-- /platform -->
<!-- platform:wordpress -->
variants: body-class scopes (`body.design-direction-<id>`) in `assets/design-preview.css` and direction-specific signature patterns, so the private preview page renders each one with `?design-direction=<id>`.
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

1. Build the three variants, list each direction's preview files in
   `directions[].preview.files`, then run
   `python3 .agents/harness/cli.py stamp-design` (it refreshes those hashes until a
   pick is approved).
<!-- platform:shopify -->
2. Run the storefront (`bun run dev`) and open `/design-preview?direction=<id>&page=home|pdp` for each direction at mobile and desktop widths and present them to
<!-- /platform -->
<!-- platform:wordpress -->
2. Create the private page with `bun run wp -- agency-theme design-preview` and open it as an editor with `?design-direction=<id>` for each direction at mobile and desktop widths and present them to
<!-- /platform -->
   the owner side by side.
3. When a real human picks one, write `context/evidence/concept-approval.json`
   (`actor_kind: "human"`, `status: "approved"`, reviewer, `recorded_at`, and
   `subject_hashes` containing the `concept_approval_subject` that `stamp-design`
   prints), and set `selection` with the direction id, the owner's rationale and
   the approval path/hash. Never self-approve.
4. Run `python3 .agents/harness/cli.py validate-concept`.
5. Hand over to ecom-design: set `design.direction.concept_id` in
   `design-record.json` to the picked id, promote the chosen direction into the
   real theme/signature layer, and delete the losing variants.

## Packaging and completion

Complexity: **complex**. Suggested supporting subfolders: **1–2**. Apply the shared folder/worker guidance in [WORKFLOW.md](../../harness/WORKFLOW.md).

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself; the user reviews and commits.

```sh
git commit -m "ecom-concept: <short imperative summary>"
```
