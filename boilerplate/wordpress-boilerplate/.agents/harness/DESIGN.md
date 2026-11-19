# Client design and component reuse contract

Version 2.3: follow [the three-input build contract](THREE-INPUTS.md) for the reusable
`guidelines.md`, generated asset/readiness plan, architecture choice and prototype/launch gates.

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

Inspect every supported moodboard image before choosing a direction. Record
`context/design/reference-observations.json` from
`.agents/harness/templates/reference-observations.example.json`, with one entry per
image containing its exact repository-relative path, current SHA-256, observed visual
facts, intended inspiration/use, rights status and provenance. Supported extensions
are `.avif`, `.gif`, `.jpeg`, `.jpg`, `.png`, `.svg` and `.webp` (case-insensitive,
including nested folders). The CLI rejects omitted images, extra/stale or duplicate
paths, path escapes, malformed entries and changed hashes. An empty moodboard needs
no manifest for backward compatibility; an explicit `{"schema_version":1,"images":[]}`
is also valid. Unsupported documents still need intake treatment, not fake image
entries. The validator checks coverage and record integrity; a reviewer checks that
observations are real and provenance claims are supported.

Translate references into abstract design principles, not copied artwork, logos,
layouts, photography, illustrations or trade dress. Never embed or trace reference
artwork. Rights to inspect a reference are not rights to publish it; approved brand
and catalog assets remain separate. Select **one primary art direction** grounded in
the audience, catalog and requirements. Do not average all references into a generic
reskin: name the primary reference/rationale in brief.md and use secondary references
only for explicitly documented, compatible gaps.

Compare the primary proposal with the starter/default and other genuinely different
options where useful. Explicitly choose distinct, requirement-linked composition,
typography, imagery, density and motion decisions, rather than varying only color;
interaction/content decisions may supplement these. Include concrete breakpoints,
image crops/aspect ratios, type roles/scale, spacing rhythm and reduced-motion
behavior. Reuse a suitable pattern when justified; do not force novelty or gratuitous
animation. Human review judges originality, direction coherence and audience fit;
JSON validation and reference counts do not.

Write `context/design/client-design.json` using the worked example in
`.agents/harness/templates/client-design.example.json`. Replace every example
value with client facts. It is not automatically copied into client context.
Also write brief.md, tokens.json, page-map.json, component-map.json and
state-matrix.md, plus the conditional reference-observations.json above. Map every
selected page/section/component, requirement and platform source to **actual supported
variants, props/slots and semantic token bindings**, plus live data reader, admin
persistence and responsive/state behavior. Search inventory first and read the source;
record exact variant/slot/token names and composition values rather than aspirational
prop names. Use reuse -> configure -> extend -> custom, with reasons for gaps; if the
library cannot express the primary direction, plan a bounded parametric extension or
client-specific composition instead of silently flattening the design into a default.
The machine-readable contract records selected reusable component families;
component-map.json records full compositions and adapter differences. New custom
component sources may be planned at design time; they must exist by implementation.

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
  compositions. Client-owned values require the existing admin editability gate.
- Do not assume a DOM React component works in native mobile, Liquid, or Gutenberg.
  Map behavior to each adapter and record unsupported props/platform constraints.

## Client presentation and implementation handoff

Before generating the full page set, produce a concrete desktop **and** mobile hero
plus representative product and collection grids using the chosen real component
variants, slots, tokens, imagery and content limits. Show the relevant breakpoints,
not merely a resized desktop screenshot. Obtain and record dated human approval of
that primary direction and these key compositions before generating every remaining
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
