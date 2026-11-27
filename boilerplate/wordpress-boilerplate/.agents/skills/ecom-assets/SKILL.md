---
name: ecom-assets
description: Produce art-directed hero, category, card and room-scene imagery from the approved design direction with the Product Studio image agent, keeping factual product photos for PDP truth and recording every image's role, source hash, brief and QA in an asset manifest.
---

# ecom-assets — art-directed imagery

Read [shared execution rules](../../harness/CONTRACT.md) and [platform ownership](../../harness/PLATFORM.md). All client inputs, outputs and evidence live under repository-root `context/`. Run this skill **after the design direction and key previews are approved (ecom-design) and before ecom-implement**. The workflow position is defined in [WORKFLOW.md](../../harness/WORKFLOW.md).

Imagery sets the ceiling of the storefront. A catalog shot in one neutral white-studio style forces a neutral site, no matter how bold the layout is. The references this harness aims for treat imagery as art direction: cutouts on colour fields, plinths, splashes, oversized type set behind the product, and styled room scenes. This skill produces that layer from the client's own product photos. It never replaces those photos where the customer needs the truth.

## Two roles, one rule

| Role | What it is | Where it may appear |
|---|---|---|
| `factual` | The client's original product photo from `context/data/products/<id>/` (or approved brand material). | PDP primary and gallery (`pdp_primary`, `pdp_gallery`), and anywhere else. |
| `art_directed` | An image_agent derivative made from a factual photo in `exact` fidelity mode. | `hero`, `category`, `card`, `lifestyle`, `room_scene`, `editorial`, `pdp_context`. Never `pdp_primary` or `pdp_gallery`. |

Art-directed images must not change product geometry, colour, material, finish, logos or part count. image_agent's fidelity gate (its `--visual` QA verdict) records that judgement for each image. A failed or missing gate blocks the asset.

Provenance stays off the page. Record it in the manifest and in admin media metadata (Shopify: a provenance metaobject linked from the product/media; WordPress: attachment post meta `_agency_asset_provenance`), or as alt context. Never render it as a visible caption, badge or overlay. Text like "GENERATED ROOM CONCEPT · SEATING INSPIRATION" printed over a hero is internal bookkeeping that leaked onto the page. The asset gate scans rendered source and previews for this and fails on it. Alt text should describe the scene for customers ("Grey executive chair in a warm oak workspace"). A legally required customer disclosure is client-approved copy recorded as a requirement. It is not internal provenance wording.

## Steps

1. **Read the approved direction.** Open `context/design/design-record.json` (`design` section), `brief.md`, `tokens.json`, the approved previews and their approval record. Extract the imagery signature: colour fields and plinth colours, crop and product scale, room-scene style, and the treatment (cutout, splash, oversized type behind the product). Type, prices and specs are always set in HTML/CSS, never in pixels.
2. **Audit the catalog imagery.** Open every supplied product image. Mark which ones are true client photos (`factual` candidates) and which are generated mockups. Reject images with baked-in text, such as shot labels ("1 Hero"), dimension lines, "(Estimated)" spec callouts or captions: they can be neither factual PDP images nor generation sources. Record the findings in `context/questions.md` when the client must supply clean originals.
3. **Write `context/media/asset-brief.json`** against [asset-brief.schema.json](../../harness/schemas/asset-brief.schema.json) (example: [asset-brief.example.json](../../harness/templates/asset-brief.example.json)). Bind `direction.source` to the record's `design` section (`section: "design"`, sha256 = `design_section_sha256` from `stamp-design`). List, per product, the factual source photos (path and hash), the parts that must stay exact, and one deliverable per storefront role with its exact size. `context/media/` is outside the input-drift domains, so assets never invalidate intake or design.
4. **Prepare image_agent jobs** (from the monorepo `agents/image_agent`, Python 3.10+ with `uv`):

   ```sh
   cd agents/image_agent
   uv run scripts/harness_bridge.py prepare <client-repo-root>
   ```

   This validates the factual photo hashes and writes `context/media/jobs/<client>-<product>/` folders, each with copied factual photos, a generated `brief.md` (fidelity `exact`, no research, no approved copy) and a `design.json` layer with one mockup per role. It also writes `context/media/jobs/design/<client>.global.json`, the image_agent global design system in its own schema, with the palette locked to the approved colour fields, and `jobs.json`.
5. **Generate per job** with the Product Studio skills, one job per session, asking before generating:

   ```sh
   /product-studio <client-repo-root>/context/media/jobs/<client>-<product> autopilot, no research
   ```

   The equivalent stage commands are `studio.py init`, `intake` (fidelity `exact`, `facts_needed: false`), `skip --stage research|factcheck`, `design`, `metadata`, then for each mockup `preflight` → harness image tool with the factual photo attached → `register`, then `qa-mark --factual na|pass --visual pass|fail --creative pass|fail`, `qa-set` and `export`. Approve `--visual pass` only when the product's shape, proportions, colour, materials and visible details match the factual photo item by item. Never use `export --force`.
6. **Check for baked-in text:**

   ```sh
   uv run scripts/harness_bridge.py qa-text <client-repo-root>
   ```

   OCR runs whenever tesseract is installed, even with `--reviewed-by`. Without OCR, open every factual and exported image and record the review: `--reviewed-by "<name>"` plus one `--seen <file>=<text>` for every image (`--seen <file>=` when it has no text); an image without an entry stops the run. An image fails on a shot or spec label, or on any text the factual photo does not have. Regenerate failed images without text.
7. **Collect into the client repository:**

   ```sh
   uv run scripts/harness_bridge.py collect <client-repo-root>
   ```

   This copies approved exports to `context/media/art-directed/<product>/` and the image_agent QA and listing records to `context/media/qa/`. It writes `context/media/asset-manifest.json` against [asset-manifest.schema.json](../../harness/schemas/asset-manifest.schema.json): factual entries (first photo `pdp_primary`), art-directed entries with role, usage, source hash, brief hash, QA gates, baked-text result and a non-visible provenance record. Refine alt text in the manifest for customers. Do not add captions to art-directed entries.
8. **Validate:** `bun run harness:assets` (`python3 .agents/harness/cli.py validate-assets --require`). The implement and later checkpoints run the same gate. Hand the manifest to ecom-admin-model and ecom-implement: art-directed images enter the admin media library with their provenance meta, and storefront slots read them by role.

## Exit criteria

- Every hero, category, card and room-scene slot in the approved page map has an art-directed asset that matches the signature system, or a recorded reason and owner.
- Each PDP's primary and gallery images are `factual`.
- `validate-assets --require` passes, with no visible provenance captions in source or previews.
- Unresolved items (missing clean originals, OCR unavailable, client approval of the generated set) are in `context/questions.md`.

## Commit suggestion

End your final response with a `Suggested commit` block. Do not run git commit yourself — the user reviews and commits.

```sh
git commit -m "ecom-assets: <short imperative summary>"
```
