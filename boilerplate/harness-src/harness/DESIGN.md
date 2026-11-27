# Client design and component reuse contract

Version 2.3: follow [the three-input build contract](THREE-INPUTS.md) for the reusable
`guidelines.md`, generated asset/readiness plan, architecture choice and prototype/launch gates.

Read [ART-DIRECTION.md](ART-DIRECTION.md) before this contract. It is the positive
quality bar: twelve annotated exemplars, a checkable definition of bold, the generic
anti-pattern fail rule, the required signature system and an industry feel spec per
page type. This contract governs truth, reuse and evidence; it does not cap ambition.

Use one shared commerce language with platform-native adapters. Reuse behavior,
semantic tokens, composition contracts and accessibility rules; make brand,
content, imagery, hierarchy and selected layouts specific to the client.
A shared library never implies identical stores or identical prop names across platforms.

## Intake and design decisions

Record audience jobs, product genre/category, buying context, locale, language,
devices, accessibility needs, price positioning and brand references in the brief.
Record gender targeting only when relevant and supplied by the client or research.
Gender identity and product genre are separate facts. Use relevance `relevant`,
`not_relevant` or `unknown`, target, evidence and rationale. Unknown is acceptable:
record an open question and inclusive provisional direction. Do not infer gender
from names/photos or map women/men to preset colors, typography or usability.
Do not collect individual shoppers' sensitive data to choose a design.

Use URL references by default. Follow [REFERENCE-RESEARCH.md](REFERENCE-RESEARCH.md):
read `context/assets/moodboard/references/urls.json`, visit every supplied URL and
compile live page/HTML/CSS/screenshot evidence, `reference-research.json` and the
standalone `reference-design-system.html` before choosing the client direction.
Design completion requires complete URL coverage and fresh hashed evidence; a
blocked visit stays unresolved. The agent performs this research with its available
tools; the CLI only validates the outputs.

Optional wireframes and supplied images remain supported. Inspect each supported
moodboard image and record exact path, SHA-256, a structured teardown (see
"Reference teardown" below), intended use, rights and provenance in
`context/design/reference-observations.json` using the schema/template. Supported image types: `.avif`, `.gif`, `.jpeg`, `.jpg`,
`.png`, `.svg`, `.webp` (case-insensitive, nested folders included). The validator
rejects missing/duplicate/stale paths, escapes, malformed entries and changed hashes.
Inputs with neither moodboard images nor crawled storefront pages may omit the
manifest or leave `images` and `pages` empty; this never exempts a supplied URL
list from live research. Generated captures
belong under `context/design/reference-research/`, outside the input moodboard.

Carry reference treatments over; never copy reference assets (see "Reference
teardown" below). Never embed or trace reference artwork. Rights to inspect a
reference are not rights to publish it; approved brand and catalog assets remain
separate. Select **one primary art direction** grounded in
the audience, catalog and requirements. Do not average all references into a generic
reskin: name the primary reference/rationale in brief.md and use secondary references
only for explicitly documented, compatible gaps.

Compare the primary proposal with the starter/default and other genuinely different
options where useful. Explicitly choose distinct, requirement-linked composition,
typography, imagery, density and motion decisions, rather than varying only color;
interaction/content decisions may supplement these. Include concrete breakpoints,
image crops/aspect ratios, type roles/scale, spacing rhythm and reduced-motion
behavior. Reuse component behavior, never the starter's look: commit the signature
system from [ART-DIRECTION.md](ART-DIRECTION.md) (at least five concrete choices,
recorded as `signature_system` in client-design.json) and push it until the store
could not be mistaken for the starter, another client or another industry. Give
every motion a purpose and a reduced-motion equivalent. Human review judges
originality, boldness, direction coherence and audience fit; JSON validation and
reference counts do not.

Write the `design` section of `context/design/design-record.json` using the worked
example in `.agents/harness/templates/design-record.example.json` (the deprecated
standalone `client-design.json` is still read for one version). Replace every example
value with client facts. It is not automatically copied into client context.
Also write brief.md, tokens.json, page-map.json, component-map.json and
state-matrix.md, plus the conditional reference-observations.json above. Map every
selected page/section/component, requirement and platform source to **actual supported
variants, props/slots and semantic token bindings**, plus live data reader, admin
persistence and responsive/state behavior. Search inventory first and read the source;
record exact variant/slot/token names and composition values rather than aspirational
prop names. Classify every mapped region as `signature` or `utility` (see "Signature
system" below). Signature regions are expected to be `custom` or `extend`: build them
in the per-client signature layer instead of configuring the starter. `reuse` or
`configure` alone is acceptable only for utility regions (cart, checkout, filters,
account, forms, legal), and even there the signature tokens and motifs still apply.
Never silently flatten the direction into a default.
The machine-readable contract records selected reusable component families;
component-map.json records full compositions and adapter differences. New custom
component sources may be planned at design time and must exist by implementation,
except for signature regions (`region: "signature"`): their sources must exist as client
theme code before approval (see Design-to-code approval below).

## Signature system

The default starter composition is a failing outcome. Every client gets a signature
system: agency-owned art direction that makes the storefront recognisably this
brand in its industry. It includes a display face (licensed and self-hosted) paired
with a text face, a motif or illustration language (SVG), a shape language (radii,
cut corners, blobs, organic dividers), at least one signature section (for example
a hero with the product composited into the scene, a marquee, colour-blocked
product cards, sticker callouts) and the decorative layers that tie them together.

- `client-design.json` must contain at least one component with `region: "signature"`
  and `approach` `custom` or `extend`. `validate-design` rejects a contract whose
  signature regions only reuse or configure the starter, or that has none.
- Signature source lives in the per-client signature layer: WordPress
  `wordpress/themes/<theme>/signature/`, Shopify `apps/storefront/app/signature/`
  (and `apps/storefront/public/signature/` for fonts and static art). See PLATFORM.md.
- Declare those files under `agency_owned` in `editability.json`. They are exempt
  from the admin-editor gate but need an owner, paths and a rationale. Signature
  sections still render merchant copy, media and products from the admin, and the
  layer must never carry reviews, ratings, prices, offers, urgency or signup claims.
- Keep accessibility stable under the signature: contrast, focus, reduced motion,
  decorative SVG hidden from assistive technology and readable text over imagery.

## Reference teardown

Draw the copy line where the legal risk actually is, not around everything bold.

- **Never copy:** logos and wordmarks, artwork and illustrations, photography,
  copy and claims, packaging graphics, or one brand's distinctive trade-dress
  *combination* (its exact palette + type + layout used together).
- **Do carry over:** section structure and order, composition, type *role* and
  scale, density, grid and asymmetry, shape language, card and divider treatment,
  interaction patterns, motion, and imagery *treatment* (cutout, scene, crop,
  background), rebuilt with the client's own brand assets, catalog and copy.
- A bold reference trait such as saturated colour blocking, oversized display
  type or organic/wavy dividers is a *treatment to adopt*, not trade dress to
  avoid. Do not let "do not copy" turn the quietest reference into the direction.

Tear down every moodboard image (`images[]`) and the REFERENCE-RESEARCH.md
step-6 crawled pages (`pages[]`, bound to its reference-research screenshot
path/hash) in
`reference-observations.json` schema version 2. Each teardown records
`section_inventory`, `grid`, `type_specimen` (role, est. px, weight, case,
tracking, family character), `palette_clusters` (hex, role, est. coverage %),
`motifs`, `divider_shapes`, `card_treatment`, `imagery_style`, at least three
`signature_moves`, at least two `carry_over` entries (move + how it is rebuilt
for the client), `do_not_copy` limited to the asset categories above, and a
`component_mapping` from each carried move to a design-system component,
variant or signature section. The validator rejects an empty `images[]` when
images were supplied, treatment words (colour, palette, typography, layout,
illustration style) in `do_not_copy` unless tied to a specific asset, a
trade-dress entry naming fewer than three combined dimensions, and a teardown
whose every signature move is blocked. Schema version 1 free-text observations
are retired. See `templates/reference-observations.example.json` for one
complete teardown. Validation proves structure; review judges accuracy.

## Parametric component rules

- Tokens own semantic colors, fonts, type scale, spacing, density, radius,
  elevation and motion. Props select size, tone, layout, alignment, content
  visibility and valid state. Slots accept brand content and live commerce data.
- Expose only meaningful combinations. Keep state and composition separate;
  model disabled/loading/selected explicitly where relevant. Skeletons, empty
  and error patterns belong to the responsible section rather than a combinatorial
  variant on every primitive. Include stock, variant, price-change and cart failures.
- Keep keyboard focus, labels, touch use, zoom/reflow, reduced motion and truthful
  loading/error behavior stable under theming. Never use a state prop to fake a
  successful purchase, subscription or consent.
- Shared components have stable IDs, typed props/manifest validation, defaults,
  slots, token hooks, responsive rules, examples, version and platform mapping.
  Extend the central library for reusable gaps; isolate genuinely client-specific
  compositions. Merchant content requires the existing admin editability gate;
  agency-owned art direction lives in the signature layer (CONTRACT.md).
- Do not assume a DOM React component works in native mobile, Liquid, or Gutenberg.
  Map behavior to each adapter and record unsupported props/platform constraints.

## Client presentation and implementation handoff

Before generating the full page set, produce a concrete desktop **and** mobile hero
plus representative product and collection grids using the chosen real component
variants, slots, tokens, imagery and content limits. Show the relevant breakpoints,
not merely a resized desktop screenshot. Obtain the owner's signed approval
(`cli.py approve --design`, run by the owner with their SSH key) of that primary direction and these key compositions before generating every remaining
page; record reviewers, artifacts, unresolved exceptions and any required reapproval.
An agent checklist or passing validator is not human approval. A changed primary
direction or approved key composition invalidates dependent approval and previews.

Use low fidelity for uncertain hierarchy/flows, with rationale when skipped.
Provide high-fidelity desktop/mobile key pages and a browse -> product -> cart ->
purchase prototype when Figma is requested. Include a curated brand/component
summary and critical loading, empty, error and inventory examples for approval.
Keep exhaustive tokens, component anatomy/variants, responsive rules, accessibility,
interaction specs, content limits and code mappings in the implementation handoff.
Reference library instances and client themes; fork masters only for justified
ownership/customization. Record approved direction, scope, dated approval and
exceptions. Figma is optional unless requested; never mark requested work complete
without a real deliverable. Designs must respect the chosen platform's capabilities.

## Enforced gates and evidence

`bun run harness:design` validates required design artifacts, client identity,
conditional moodboard reference coverage/hashes/paths, audience/gender decision,
requirement links, non-color decisions, selected component sources/parameters,
mobile/desktop and core states; later design-dependent checkpoints use the same
reference validator. `design` checkpoint evidence
must include check IDs `audience-fit`, `brand-differentiation`,
`parameter-contracts`, `responsive-states`. Attach the concrete preview,
reference comparison and review record under context/evidence with real hashes.
Do not manufacture client approval; pending required approval blocks completion.

The same gate requires `signature_system` in client-design.json: at least five
distinct elements with concrete values (no lone adjectives such as neutral, clean,
modern or minimal, and no TBD), at least three colour values in `palette_roles`
and a `recurring_motif` on at least three page types. See ART-DIRECTION.md section 4.
Older client designs without it must add one and revalidate design.

Later checkpoints revalidate this contract. `verify` and `release` additionally
require `client-design-match` and `responsive-states` check IDs on their stage
evidence: compare the actual implementation against the approved direction on
mobile/desktop and selected surfaces, inspect computed themes, exercise relevant
states and retained keyboard behavior. Include screenshots and interaction
results. Existing editability gates still require admin save/readback and runtime
propagation. A build, SSR render or token-parity check does not replace visual proof.
Input changes already invalidate design and downstream stages through the design
fingerprint. Version 2.1 requires older clients to supply these records and rerun
approval/verification; it does not silently certify old approvals. Version 2.2
adds exact moodboard path/hash observations and structured library recipes; older
clients with reference images must add coverage and revalidate design.

## Expanded storefront library handoff

Read `docs/architecture/expressive-commerce.md` before selecting sections. The
version-2 component contract and four non-client-specific sequence recipes are in
`packages/components/contracts/` (Shopify) or `modules/components/contracts/`
(WordPress). Use them as structured candidates in page-map/component-map rather
than inventing unsupported variants. A recipe is not a final client design or a
substitute for original assets/content.

Shopify's structured home composition is validated by
`packages/commerce-core/src/home-layout.ts` and rendered by
`apps/storefront/app/components/sections/home-sections.tsx`. Preserve stable IDs,
repeatable families, server validation and loader-owned data. Legacy CSV settings
remain supported. WordPress uses native blocks/patterns and Woo adapters; map
`agency-storefront/*` limits separately from standalone `agency-ui/*` content.
Never fake a provider to complete a recipe.

## Component contract regression checks

Before accepting parameter mappings, run `bun run check:design-system` and the
platform component checks. Shared `contracts/commerce-ui.json` inside the component
package documents Hero layouts/tones/slots/defaults and ProductGrid state precedence.
Do not copy native prop names between adapters. The WordPress strict checker rejects
undocumented or unconsumed customization hooks; the React check compares actual
exported TypeScript options to the intent contract. Browser preview checks must
confirm computed tokens, image coverage, line-height and responsive/UI-state behavior;
passing a manifest or SSR check alone is insufficient. See the component README
for the isolated fixture commands.


## Output quality acceptance (2.5)

Follow [QUALITY.md](QUALITY.md) for source-to-screen catalog/media coverage,
industry/audience color and typography preflight, route-specific anatomy and states,
closed parameter contracts, current browser geometry/contrast/content evidence and
independent scored review. Run `inventory-content` before deriving the catalog
adapter, `validate-quality --phase design` before full page generation and
`validate-quality --phase implementation` / `--phase review` before acceptance.
Passed checkpoints enforce these outputs; hashes and unit passes alone cannot
certify the design. Keep prototype progress, genuine design approval, observed UI
quality and real commercial launch as separate claims. Existing clients must
reconcile these new contracts; do not copy template/client-private evidence.

## Design-to-code approval (2.6)

The design stage is approved against running code in the client theme. Paperwork
alone cannot pass it.

- **Concept first.** `ecom-concept` builds three directions as switchable home and
  PDP variants of the design preview. Each names its signature system (display
  face, palette roles, shape language, motif, card treatment, hero scene, imagery
  treatment), and every pair differs on at least 4 axes. Each direction has its own
  preview files and its own hero and card composition sources. The owner's pick is
  recorded in `context/design/concept.json` with an approval the owner signs
  (`cli.py approve --subject-hash <concept_approval_subject>`; `cli.py validate-concept`).
- **One design record.** `context/design/design-record.json` merges the former
  `client-design.json`, `quality-plan.json` and `build-readiness.json` into the
  sections `design`, `quality_plan` and `readiness`
  (`schemas/design-record.schema.json`). For this version the validators still
  read the three legacy files when the merged record is absent, so existing
  clients keep validating at later stages. A new design approval needs the merged
  record; `stamp-design --migrate` converts and parks the old files under
  `context/design/migrated/`. The legacy writers are deprecated.
- **Signature layer + preview.** Shopify: the `/design-preview` route (dev/preview
  only; it returns 404 in production unless `DESIGN_PREVIEW=1` and is always
  noindex). WordPress: the `design-preview` pattern category, rendered on the
  private page from `wp agency-theme design-preview`. Both render hero, collection
  grid, product cards and PDP above-the-fold (Shopify also renders the cart
  summary) with the real tokens and components and clearly labelled sample data.
- **`cli.py stamp-design`** computes the source hashes, the changed theme file set
  against `.agents/harness/baseline/theme-baseline.json`, the preview file list
  and the freshness fields, and prints the owner's approval command. Agents do not
  hand-author hashes or approvals. Stale readiness source hashes are reported, and
  only `--refresh-readiness` rewrites them.
- **Gate.** A passed design checkpoint requires all of the following: the signature
  layer differs from the boilerplate baseline (preview-only edits do not count);
  the stamp is current; every `region: "signature"` component source exists and at
  least one of them is changed client code (planned sources are not allowed for
  signature regions); `design.direction.concept_id` matches the approved pick; and
  the owner-signed `design-approval.json` covers the plan, design, preview and
  signature-layer hashes and names the preview files with their hashes. Later stages keep the record and approval
  integrity, but the theme may continue to evolve.
- Boilerplate maintainers regenerate the baseline after changing theme or
  storefront style files: `python3 .agents/harness/cli.py theme-baseline --write`
  (`harness:check` fails while it is stale). It also pins the baseline's SHA-256 as
  `theme_baseline_sha256` in `.agents/harness/version.json`; a baseline that does not
  match the pin is refused.
