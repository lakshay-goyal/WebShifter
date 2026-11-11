# Client design and component reuse contract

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

Compare the proposal with the starter/default (and agency-owned public references
where useful). Document at least two non-color design decisions tied to real
requirements: typography, composition, imagery, density, content, interaction or
motion. Reuse a suitable pattern when justified; do not force novelty, add gratuitous
animations, or copy another client's private designs. Human review judges whether
the direction fits; a JSON validator cannot judge originality or audience fit.

Write `context/design/client-design.json` using the worked example in
`.agents/harness/templates/client-design.example.json`. Replace every example
value with client facts. It is not automatically copied into client context.
Also write brief.md, tokens.json, page-map.json, component-map.json and
state-matrix.md. Map every selected page/section/component, requirement and
platform source, actual supported props/slots, token bindings, live data reader,
admin persistence and responsive/state behavior. Search inventory first and read
the source; use reuse -> configure -> extend -> custom, with reasons for gaps.
The machine-readable contract records the selected reusable component families;
component-map.json records the full compositions and adapter differences.
New custom component sources may be planned at design time; they must exist by implementation.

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
audience/gender decision, requirement links, non-color decisions, selected component
sources/parameters, mobile/desktop and core states. `design` checkpoint evidence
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
approval/verification; it does not silently certify old approvals.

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
