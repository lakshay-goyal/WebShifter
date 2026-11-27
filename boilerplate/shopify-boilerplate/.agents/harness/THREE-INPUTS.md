# Building from business intake, visual references and guidelines

These are the three human-authored input groups. The harness agent derives the
requirements, design, asset production plan, implementation tasks and evidence;
the client does not have to write those internal JSON files.

1. Put the original business questionnaire/PRD in `context/intake/`. Preserve
   unanswered answers and distinguish preferences, requests and agreed scope.
2. Supply this client's website and research citation URLs in
   `context/assets/moodboard/references/urls.json` using the
   [example](templates/reference-urls.example.json). Follow
   [REFERENCE-RESEARCH.md](REFERENCE-RESEARCH.md) to visit every source at agent
   runtime and derive dated HTML/CSS/screenshot evidence and an HTML design-system
   study. Screenshots are generated evidence, not required client inputs. Optional
   wireframes/images may live under `context/assets/moodboard/`; label their role
   and liked/disliked traits. A reference is inspiration, not approval or proof of
   unseen backend functionality. Keep references specific to this client.
3. Copy [templates/guidelines.md](templates/guidelines.md) to
   `context/intake/guidelines.md` and fill the known decisions. `Agent proposes`
   and `Unknown` are valid answers. Do not present proposed business rules as facts.

Approved logo/font/media files and catalog exports can arrive later as attachments
or authorized platform access referenced by these inputs. They are dependencies
for a publishable store, even when they are not additional planning documents.
Credentials are supplied through the runtime's secure configuration, never Markdown.

## What the agent compiles

Use `ecom-intake` to preserve document coverage, extract facts with provenance and
write only consequential questions. Label assumptions and map each to affected
tasks. A selected checkbox is a request; it does not supply the rules for a
marketplace, manufacturing workflow, CRM or chatbot. Scope all selected work, and
keep unrelated work moving when one external dependency is missing.

Use `ecom-design` to research every supplied URL, inspect optional images and choose a coherent direction based on
the actual audience and buying task. Derive:

- Live URL research and HTML design-system sheet from REFERENCE-RESEARCH.md,
  existing design artifacts and the structured reference teardowns (every
  moodboard image and the required crawled pages) from DESIGN.md. Carry reference
  treatments over; never copy reference logos, art, photography or copy.
- `context/design/asset-plan.md`: one row per needed media/font asset, its section,
  desktop/mobile dimensions, aspect ratios, crop/focal point, background/alpha,
  subject, product accuracy constraints, owner, source/license, approval, status,
  generation permission, fallback and delivery deadline. Separate real product
  truth from decorative scenes. Include prompts/shot lists where production is
  authorized, and final storage/upload/alt-text requirements.
- `context/design/build-readiness.json` from the
  [example](templates/build-readiness.example.json) and
  [schema](schemas/build-readiness.schema.json). This is agent output, not a
  fourth intake form. Hash original business files and the exact guidelines;
  image hashes remain in `reference-observations.json`. Record actual platform
  architecture, prototype/production target, asset readiness, assumptions and
  catalog/payment/delivery/tax/policy/access/integration dependencies. Include
  category-specific dependencies and all proposed facts that block launch.

Every `ready` asset needs an exact local approved brand/catalog source hash plus
an approval reference. Keep an approved upload source under `context/assets/brand/`
or `context/data/products/` even when runtime delivery uses a CDN/provider URL.
Do not fetch remote content merely to bypass licensing or access restrictions.
A reference image cannot become production art just by changing its status.

## Asset-aware design and originality

When actual images are missing, generate hierarchy, responsive layouts, reusable
components and previews. State which compositions remain provisional in the plan,
alt context or admin metadata, never as visible captions on the page.
Use a dimensionally correct placeholder that already carries the committed
signature system from [ART-DIRECTION.md](ART-DIRECTION.md) (palette surface, shape
language, motif, original authorized decoration), never a grey box. A missing photo
lowers asset fidelity, not ambition. Never invent a merchant product photo, finish,
certification, customer review, price, delivery promise or stock quantity. Generate decorative media only when
authorized and tools are available. Preserve product identity and accuracy when
editing real product photography. Record unavailable tools or missing licenses
as dependencies instead of claiming the assets were created.

Define the layout *and* an asset production route together. For layered campaigns,
specify foreground cutout, backdrop, secondary props, typography clearance, stacking,
mobile crop and an accessible static fallback. An asset description alone does not
render an original shoot, illustration, 3D scene or animation.

For each project, justify composition, type, imagery, rhythm, content hierarchy and
motion against the audience and catalog. Compare the result to the default starter
and any supplied privacy-safe descriptions of prior work. Do not access another
client's repository/private inputs for comparison. Record intentional similarities
as reusable behavior and meaningful differences as design decisions. Do not rotate
presets by industry or treat a color/font swap as a distinct design. Existing recipes
are candidates; extend the library or isolate a client composition when necessary.

## Platform boundary

- `hydrogen_typescript`: the Shopify repo's TypeScript/React/Hydrogen storefront.
  Shopify still owns commerce and hosted checkout. There is no native Liquid theme
  tree; a Liquid theme is separate scope. Provider entitlements and headless app
  compatibility need current verification.
- `wordpress_native`: the WordPress repo's PHP/CSS/JS block theme, Gutenberg and
  WooCommerce modules. TypeScript tooling does not make that runtime TypeScript.
- `wordpress_headless_typescript`: a separately planned TypeScript frontend with
  WordPress/WooCommerce as backend. It is not implemented by selecting this enum.
  Plan consumer routes, preview, caching, authentication, cart/session, gateway,
  editor propagation, deployment and integrated acceptance before promising it.

Check the actual architecture and current official platform/provider documentation.
Do not silently replace native WordPress or Hydrogen with another framework.

## Gates and continuation

`bun run harness:readiness` validates the compiled input/asset/dependency record and
reports remaining launch blockers; a prototype may pass this planning check.
A catalog with schema-valid products but provisional prices may pass the catalog
checkpoint only as an explicit `outcome: "prototype"` record with blockers and
`prototype_only: true`. Design readiness must also target `prototype`. Public
verify/release still require `outcome: "passed"` plus launch readiness.

`bun run harness:readiness --launch` additionally rejects prototype targets and
unresolved entries marked as launch dependencies. `harness:design` requires the
readiness record. Passed `verify`/`release` checkpoints run launch validation too.
Design readiness is not approval of production, and the launch command is not a
replacement for the existing provider/browser/admin/evidence checks.

Classify `blocks_launch` against requirements: every missing in-scope essential
asset, unresolved commercial rule and required provider belongs there. Omit
optional sections cleanly when justified; do not bypass a dependency by marking
it optional or `not_required`. The validator checks record integrity, hashes,
identity and declared blockers. Human review checks completeness and truth.

Before the full page set, show the existing required desktop/mobile hero and grids,
plus a representative PDP/purchase state and any signature scene. Record whether
media are final and what must be re-reviewed after replacement. Follow the existing
human design approval requirement; do not introduce repeated permission prompts
for already authorized reversible work. Continue independent implementation with
visible blockers. Never relabel a prototype as a finished live commerce store.

Version 2.3 migration: existing clients need the generated readiness record and
`asset-plan.md` before passing a new design checkpoint. Revalidate the sources,
review changed compositions and refresh downstream evidence. Do not manufacture
missing historic approvals or silently upgrade a client's business facts.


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

Since 2.6 the generated readiness plan is the `readiness` section of
`context/design/design-record.json`; standalone `build-readiness.json` is still read
for one version.
