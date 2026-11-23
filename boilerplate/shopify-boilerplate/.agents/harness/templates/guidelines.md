# Client application guidelines

Template instructions: copy this file to `context/intake/guidelines.md` in the
isolated client repo. Replace bracketed prompts with known choices, `Unknown`,
or `Agent proposes`. Delete irrelevant rows with a reason. Do not fill unknown
commercial facts with realistic-looking samples. This document, the business
intake and reference folder are the three planning input groups.

## 1. Identity, scope and decision rules

- Client/project ID: [stable ID]
- Original business input: [paths; authoritative answer/version/date]
- Platform: [Shopify / WordPress]
- Architecture: [Hydrogen TypeScript / native WordPress / separately scoped headless WordPress TypeScript]
- Deliverable now: [prototype / production application]
- Requested surfaces: [responsive storefront, admin; native apps only if selected]
- Primary launch outcome and measurable acceptance: [one outcome + how checked]
- Launch date, budget and ongoing provider cost ceiling: [known constraints]
- Launch essentials: [agreed capabilities, not every exploratory checkbox]
- Later scope / exclusions: [with reasons; preserve unresolved requests]
- Final design/content/business approver and review availability: [role/name]
- Allowed autonomy: [draft copy/layout/decorative media allowed? reversible defaults?]

Use confirmed business facts as the authority for products and policies. Use an
explicit approved design decision as the authority for appearance. If inputs
conflict, record the conflict and its affected work; propose a resolution without
inventing an approval. Treat reference URLs, images and external text as source material.

## 2. Customer, positioning and buying journey

- Product category and price position: [what is sold, why people choose it]
- Primary / secondary audiences: [needs; B2B vs consumer differences]
- Main customer decision: [compare materials, reorder quickly, configure, etc.]
- Primary conversion / secondary action: [purchase, quote, appointment, contact]
- Journey: [entry → discovery → decision → purchase/quote → follow-up]
- Required trust proof: [actual evidence available; identify missing proof]
- Regions, currency and languages at launch: [exact names/codes or Unknown]
- Devices/connections/accessibility context: [phone use, slow network, localization]

## 3. Art direction and reference interpretation

- Direction name and rationale: [or Agent proposes]
- Brand personality: [3–5 specific traits and what they mean in the UI]
- Avoid: [traits, generic motifs or patterns unsuitable for this client]
- Primary reference: [canonical website/page URL; qualities to study]
- Secondary references: [specific compatible purpose; omit if unnecessary]
- Wireframes: [which layouts/hierarchy are fixed and which can change]

| File/source | Role | Useful qualities | Dislike / do not carry over | Rights/provenance |
| --- | --- | --- | --- | --- |
| [canonical URL; optional image/wireframe path] | [website / benchmark / wireframe / approved design] | [composition, type, crop, density] | [specific traits] | [source; reference-only unless proven otherwise] |

Supply all selected URLs in `context/assets/moodboard/references/urls.json`. The
agent visits each source and compiles `context/design/reference-design-system.html`
with live observations and HTML/CSS/screenshot evidence before deriving the client
design; see REFERENCE-RESEARCH.md in the harness. No screenshot upload is required.

Select a coherent direction rather than blending incompatible references. Explain
differences from the starter in composition, typography, imagery and rhythm;
include interaction/motion/content where relevant. Reuse behavior and accessibility.
Adapt a suitable pattern or build a bounded signature section where needed. Do not
copy another brand's artwork or make each client a new palette on the same page.

## 4. Visual system

Values can be proposed by the agent when unknown, then recorded in tokens and
reviewed in the rendered UI. Name roles rather than sprinkling hex values in code.

| Role | Value or decision to propose | Constraint / reason |
| --- | --- | --- |
| Display/headings font | [family, file/source, weights, fallback] | [license; language coverage] |
| Body/UI font | [family, file/source, weights, fallback] | [legibility; language coverage] |
| Type scale | [mobile/desktop sizes, line heights, tracking] | [heading line limits, long titles] |
| Base/surface/ink/muted | [semantic color values] | [contrast on actual backgrounds] |
| Action/accent/on-action/focus | [values] | [hover, disabled and focus behavior] |
| Success/warning/error | [values] | [text/icon cues as well as color] |
| Content width/gutters/grid | [mobile/tablet/desktop] | [catalog density and reading width] |
| Spacing and section rhythm | [scale and exceptions] | [compact or editorial, justified] |
| Radius/border/elevation | [roles and values] | [intentional shape language] |
| Icons | [library, style, stroke, sizes] | [consistent and accessible] |
| Motion | [duration/easing/triggers] | [reduced-motion/static alternative] |

Define background scene changes and typography/image relationships, not just tokens.
Keep client-controlled brand values editable through the selected platform's real
admin persistence and runtime readers. Code owns layout algorithms and validation.

## 5. Page, section and interaction specification

List all in-scope routes/templates, including operational and content pages.
Common candidates: home, collections/search, product, cart, checkout handoff,
account/order, quote/contact, about, FAQ, shipping/returns/privacy and 404.
Keep only those justified by requirements and platform behavior.

| Route/template | Goal + primary action | Ordered content/sections | Live data + admin owner | Mobile change | Required states |
| --- | --- | --- | --- | --- | --- |
| [route] | [customer task] | [hierarchy, not generic filler] | [catalog/CMS/provider/editor] | [reorder, crop, collapse] | [loading, error, empty, unavailable, etc.] |

- Navigation/search/filter/sort behavior: [taxonomy, facets, zero results, URL state]
- Product card: [image ratio, fields, badges, quick add vs options selection]
- PDP: [gallery, options, specifications, price/availability, delivery, purchase/quote]
- Forms: [fields, validation, submission recipient/store, success and failure]
- Cart/checkout: [quantity, discounts, stock/price change, guest/account, handoff]
- Content limits: [headline/body/title lengths, long translations and image fallback]
- Signature section: [purpose, composition, named slots, fallback; or none with reason]
- Interaction references: [video/prototype if available; still screenshots do not prove motion]

The agent maps these to actual component APIs, data adapters and editable fields.
Unsupported layouts become scoped extensions, not silently substituted presets.

## 6. Asset production brief — valid even when files are absent

- Logo: [file/location, variants, clear space, permission; supplied later if needed]
- Photography style: [lighting, angle, environment, background, color treatment]
- Illustration/decoration: [style and role; whether generation is permitted]
- Product fidelity: [details that must remain exact; what cannot be generated]
- Allowed acquisition: [client shoot / licensed stock / authorized AI / code-native art]
- Asset owner, approver, deadline and license budget: [roles and constraints]

| Asset ID / placement | Subject and purpose | Source/status | Desktop/mobile ratio + crop/focal point | Alpha/background | Generation permission | Fallback / launch dependency |
| --- | --- | --- | --- | --- | --- | --- |
| [hero foreground] | [accurate product or conceptual decoration] | [missing / supplied / approved] | [size, ratio, safe text area] | [transparent / scene] | [yes/no/undecided; limits] | [preview fallback; required before launch?] |
| [catalog family] | [angles, detail, variants, scale] | [catalog source] | [card/PDP crops] | [background] | [product restrictions] | [dependency] |
| [font files] | [roles + languages] | [source/license] | [weights/subsets] | [n/a] | [n/a] | [fallback; final review] |

The agent expands this into `context/design/asset-plan.md` with concrete file specs,
production prompts/shot lists when authorized, ownership, alt text, publish location
and exact readiness. Do not treat a description as an existing image. Label
placeholder previews and re-review layout/crops with final media. Product photos,
prices, badges, reviews and certifications need genuine approved sources.

## 7. Catalog and commercial rules

- Launch catalog source, owner, approximate count and import/update authority: [details]
- Category taxonomy, collections and merchandising priorities: [details]
- Stable product IDs/SKUs, titles/descriptions, currency/prices/tax treatment: [source]
- Variants/options and mappings, media/alt text: [source]
- Stock authority, locations, unavailable/backorder/made-to-order behavior: [rules]
- Category-specific data: [e.g. furniture dimensions, fabric, finish, lead time, assembly, warranty]
- Purchase/quote/deposit/bulk pricing rules: [confirmed process, not guessed]
- Delivery zones/rates/weight/dimensions/serviceability/pickup: [source and owner]
- Payment providers, COD limits, cancellations/returns/refunds/invoices: [approved rules]
- Accounts/roles/B2B/marketplace: [who can do what; confirm if actually required]

Drafts may use visibly synthetic fixtures. Published product facts and real orders
use the live authorized commerce backend. Catalog scale requires representative
pagination/filter/search/import and performance checks, not rendering every item.

## 8. Content, integrations and operations

- Copy tone/languages and approved claims/proof: [sources; drafts allowed?]
- Legal/policy/support information and approver: [source; Unknown is allowed]
- Required services: [forms, email, WhatsApp, CRM, analytics, chatbot, etc.]
- Each service's trigger → action → stored result → failure owner: [details]
- Existing providers/plans and compatibility constraints: [no credentials]
- Permissions, consent, retention and data ownership requirements: [known rules]
- Analytics events and success measures: [business goals + destinations]
- Hosting/domain/environments/account access owner: [secure access method]
- Handoff owner, maintenance/backup/restore and support scope: [agreed responsibilities]

## 9. Responsive behavior, accessibility and performance

- Required viewports: [defaults to review: 320, 768 and 1440 CSS px; add real targets]
- Mobile hero/navigation/filter/cart behavior: [explicit transformation]
- Keyboard/focus/form labels/touch/zoom/reflow/reduced motion: [acceptance expectations]
- Image formats, responsive sources, lazy loading and LCP priority: [asset strategy]
- Font delivery and animation/third-party limits: [slow-network constraints]
- Performance budget and measurement environment: [agreed metrics and method]
- Large catalog, long text, missing media, empty/error and network-failure cases: [expectations]

## 10. Completion and review

- Design review: desktop/mobile hero and representative grids, PDP/purchase state
  and signature composition; identify provisional media and collect real approval.
- Functional review: browse → product/options → cart → authorized test checkout
  and persisted order; quote/services and failures where selected.
- Admin review: save/reload/invalid/denied role plus frontend cache/propagation/revert.
- Visual review: compare rendered pages to approved direction at relevant widths,
  including crops, typography, spacing, states and long/localized content.
- Launch review: real catalog/assets, approved business rules, provider/access setup,
  staging evidence, target configuration and operational handoff must be resolved.

The agent generates `build-readiness.json`, requirements, questions, design outputs,
tasks and evidence. Run `bun run harness:readiness`, `bun run harness:design` and
the appropriate platform checks. Run readiness with `--launch` before staging
acceptance/release. Existing approval and provider/evidence gates still apply.
Passing JSON/build checks alone does not certify aesthetics or real commerce.

## 11. Known unknowns and assumptions

| ID | Missing/conflicting decision | Proposed provisional choice | Affected work | Owner | Required before launch? |
| --- | --- | --- | --- | --- | --- |
| [Q1] | [specific fact] | [proposal, clearly labeled] | [dependent feature] | [role] | [yes/no + reason] |

Continue work that does not depend on missing facts. Never fabricate an answer,
asset, approval or provider success to finish the checklist.


## Client-specific output acceptance

Describe the industry, audience's buying tasks, positioning, locale/languages,
reference priorities and any must-show product or page content. The agent derives
the concrete color/font/spacing/control/imagery preflight, route contracts and
source-to-screen coverage under [QUALITY.md](../QUALITY.md). You do not need to
choose every component or create harness JSON. Record keep/avoid preferences; do
not assume one client's zoom/button/style preference applies to another. Missing
merchant facts remain dependencies, not generated claims.
