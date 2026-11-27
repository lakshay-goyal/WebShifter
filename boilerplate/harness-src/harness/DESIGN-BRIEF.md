# Design brief: read this before you design

This brief is the required reading for design work. Read
[ART-DIRECTION.md](ART-DIRECTION.md) first if this harness version ships it, then
this page. The provenance, hash and approval rules are in the appendix at the end. The
validators enforce them, so you don't need to memorise them before you start designing.

## 1. The quality bar

The goal is a store that only this client could own. It should be bold, clearly
art-directed and specific to its industry. Correct but generic is a failure.

- **Industry test.** Hide the logo and the product photos. A shopper should still be
  able to tell the category, the price position and who the store is for, from the
  composition, type, rhythm and voice alone.
- **One primary direction.** Name it and say why it fits this audience, catalog and
  buying task. Choose one primary reference and use secondary references only for
  documented gaps. Never average the references.
- **A signature system.** Define two or three signature moves that repeat on every
  page type, not only on the home page. Examples are a type treatment, a crop or grid
  rule, a material or texture motif, a way of merchandising, or a navigation pattern
  that belongs to this category. Each move maps to real tokens, props and slots, or to
  a bounded custom composition.
- **Decisions beyond colour.** Commit to composition, typography, imagery and crops,
  density and rhythm, and motion. A palette or font swap on the starter is not a design.
- **Real material.** Use the client's actual catalog, imagery and facts. Where
  something is missing, use a labelled, dimensionally correct placeholder. Never
  invent product photos, reviews, prices, certifications or delivery promises.
- **Bold, not hostile.** The signature work serves the buying task. Text stays legible,
  filters stay findable, focus stays visible, and motion has a reduced-motion version.

## 2. Visual targets

### Where the reference images are

| Source | Path | How to use it |
| --- | --- | --- |
| Client reference sites | `context/assets/moodboard/references/urls.json` | Visit every URL. Study desktop and mobile home, a listing page and a product page. |
| Optional wireframes and images | `context/assets/moodboard/` | Wireframes fix hierarchy where marked. Images show the qualities the client likes or dislikes. |
| Approved brand assets | `context/assets/brand/{logos,fonts,images,videos}/` | These are the only brand art you may publish. |
| Real product media | `context/data/products/<id>/images/` | Product truth. Plan crops and focal points for these files. |
| Your research captures | `context/design/reference-research/<id>/` | Screenshots, HTML and CSS you saved. They are study material, not assets. |
| Your study sheet | `context/design/reference-design-system.html` | Cross-reference findings, with the adapt and avoid decisions for each reference. |

For each primary reference, write down the principle you adapt (for example "an
editorial split hero with a dense spec rail") and what you reject. Don't copy their
art, logos, photography, copy or code.

### Page types to design

Design these routes as first-class pages. Each one carries the signature system.

| Page type | Semantic roles | States to show |
| --- | --- | --- |
| Home | hero, discovery, next action | default, focus |
| Listing (collection or search) | results, filters, sort, empty | default, empty, focus |
| Product detail | media, summary, details, next action | default, unavailable, focus |
| Cart | lines, summary, empty | default, empty, error, focus |
| Story or article | introduction, sections, next action | default, long content, focus |
| Form (contact, quote) | introduction, form, feedback | default, error, focus |
| Signature scene | the client-specific moment, such as a lookbook, configurator or material story | default, reduced motion |

**Key previews come first.** Before you generate the full page set, render the
desktop and mobile hero, a product grid, a collection grid, one product-detail
purchase state and the signature scene, using the real variants, tokens and client
media. Show the real breakpoints, not a desktop screenshot that has been resized.

### Where your design lands

<!-- platform:shopify -->
- Hydrogen/React storefront: sections in `apps/storefront/app/components/sections/`,
  primitives and patterns in `packages/components/` (contracts and recipes in
  `packages/components/contracts/`), home composition validated by
  `packages/commerce-core/src/home-layout.ts`.
- Client-editable values (type, colour, spacing, images, labels, section order) go
  through `ecom-admin-model` into Shopify metafields or metaobjects, or into embedded
  settings. Tokens in files are defaults only.
<!-- /platform -->
<!-- platform:wordpress -->
- Native block theme in `wordpress/themes/agency-block-theme/` (`theme.json`, templates,
  parts, patterns), with `agency-ui/*` and `agency-storefront/*` Gutenberg blocks from
  `modules/components/` (contracts and recipes in `modules/components/contracts/`).
  WooCommerce cart and checkout stay native.
- Client token fragments go through `packages/design-tokens` and are passed with
  `--tokens` to `apply-theme.mjs`. Client-editable values must persist in the Site
  Editor or a custom settings UI, defined through `ecom-admin-model`.
<!-- /platform -->
- Read `docs/architecture/expressive-commerce.md` before choosing sections. Find
  existing pieces with `bun run harness:find <term>`, then read the source. Work in
  this order: reuse, configure, extend, custom. If the library can't carry the
  direction, plan a bounded parametric extension. Don't fall back to the starter look.

## 3. What failing looks like

The work fails if any of these is true:

- The result is the starter with new hex values and fonts.
- The hero is a centred headline over a stock-style image with a "Shop now" button,
  followed by identical four-up card rows at the same height and rhythm.
- The pages could belong to any industry. A furniture store reads like a skincare store.
- The references were averaged: a little of each, committed to none.
- The signature move appears only on the home page, and the listing, product and cart
  pages fall back to defaults.
- Novelty hurts the buying task: text over busy images, hidden filters, motion with no
  reduced-motion version, or a product-detail page with no clear purchase path.
- A photo, review, price, stock count or claim was invented.
- The mobile view is a shrunken desktop screenshot.
- An agent checklist or a passing validator is presented as client approval.

## 4. Essential workflow

1. **Inputs.** Read `context/intake/` (questionnaire and `guidelines.md`), the reference
   manifest and the catalog in `context/data/products/`.
2. **Research.** Visit every reference URL with the browser tools you have. Save dated
   captures and compile the study sheet. A blocked URL stays blocked; record the
   attempt and never invent observations.
3. **Direction.** Write `context/design/brief.md`: the named primary direction, the
   signature system, the adapt and avoid decisions for each reference, and the
   gender-relevance decision (relevant, not relevant or unknown, with evidence; never
   inferred).
4. **System.** Write `tokens.json`, `page-map.json`, `component-map.json` and
   `state-matrix.md`, mapped to real variants, props, slots and tokens. Write
   `client-design.json` from the template.
5. **Assets.** Write `asset-plan.md` and `build-readiness.json`, covering crops, licences,
   owners, generation permission and launch blockers.
6. **Quality plan and previews.** Write the design record's `quality_plan` section and render the key previews
   with real content.
7. **Validate.** Run `bun run harness:design`, `bun run harness:readiness` and
   `bun run harness:quality:plan`. Fix what they report. Open the appendix document a
   failure names, and only then.
8. **Approval.** Stop and ask the owner to approve the direction and the key previews
   before you generate the remaining pages. The owner runs
   `python3 .agents/harness/cli.py approve --design --reviewer <principal> --key <their ssh key>`;
   never write or sign an approval yourself. Reversible
   prototype work can continue while approval is pending, as long as the pending
   status is visible.

These rules hold even if you never open the appendix: preserve every client input,
keep unknowns marked Unknown, never copy reference artwork, never fake approval or
evidence, and make client-owned values editable in the dashboard.

## 5. Appendix: rules enforced by validators

Consult these documents only when a validator fails, or when you need an exact field,
schema or command. They aren't required reading before you design.

| Document | Governs | Enforced by |
| --- | --- | --- |
| [CONTRACT.md](CONTRACT.md) | Context folder, scope, editability, TDD, evidence, workers | stage checkpoints |
| [PLATFORM.md](PLATFORM.md) | Platform ownership, commands, existing checks | platform checks |
| [WORKFLOW.md](WORKFLOW.md) | Milestones, evidence protocol, output contracts | `cli.py` stage gates |
| [DESIGN.md](DESIGN.md) | Design artifacts, image observations, approval, component rules | `harness:design` |
| [THREE-INPUTS.md](THREE-INPUTS.md) | Asset plan, build readiness, launch blockers | `harness:readiness` |
| [REFERENCE-RESEARCH.md](REFERENCE-RESEARCH.md) | URL research records, captures, hashes | `harness:design` |
| [QUALITY.md](QUALITY.md) | Quality plan, route contracts, observations, scored review | `harness:quality` |
