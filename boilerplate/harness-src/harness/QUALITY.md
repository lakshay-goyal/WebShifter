# Output quality acceptance — harness 2.5

This is an additional acceptance layer for generated client applications. It does
not choose an industry preset, launch a model/browser, invent missing business facts,
or certify aesthetics from JSON. Existing platform, reference, editability and
launch gates remain mandatory. The generator executes the work with its available
tools; the CLI checks current contracts, measurements, input preservation and review.

## Commands and stage gates

```sh
bun run harness:content                        # inventory catalog leaves and media; safe to re-run (archives old ledger, keeps unchanged dispositions)
bun run harness:quality:plan                   # preflight/route/parameter contracts, no approval claim
bun run harness:quality --phase implementation # current measured implementation evidence
bun run harness:quality --phase review         # independent scored review + hard checks
```

`catalog` completion requires `context/catalog/coverage.json`. Pending dispositions
are allowed while planning. `design` completion requires a complete quality plan,
no pending catalog dispositions, actual viewport previews and an owner approval
record. An approved design checkpoint is distinct from a reversible prototype:
continue authorized independent work while recording the design stage in progress;
never manufacture approval. Passed `implement` requires projection/render evidence
and browser page/state/viewport coverage. Passed `review`, `verify` and `release`
require the current independent quality review in addition to the existing gates.

Upgrades intentionally invalidate older acceptance until these records exist.
Initialization never creates pretend client evidence. Do not weaken a check to
keep an older client green. Use `runtime_pack.py --upgrade-from ...` to plan and
apply a conflict-free same-platform tooling upgrade, then reconcile the client.

## 1. Preserve every input without publishing unverified facts

`inventory-content` reads every nonempty JSON leaf in
`context/data/products/*/metadata.json`, including custom nested attributes, and
hashes each actual supplied media file with its declared role. It has no chair,
apparel, beauty or other industry field allowlist. No source value or image is
modified. Inventory all product metadata, not merely an initial image-led subset.

Resolve each generated entry using one of:

- `mapped`: a named runtime destination; `projection` points to the actual exported
  adapter JSON and a JSON pointer retaining the exact source value.
- `review_only`: a named private review destination, preserving draft/estimated
  values and technical media without asserting public product truth.
- `withheld` or `excluded`: a specific `reason` and accountable `owner`. Distinguish
  merchant confirmation, rights, genuine internal metadata and an explicit scope
  exclusion. “Not used by the starter” is not a valid business reason.
- `pending`: permitted only in catalog planning, never completed design/implementation.

Each mapped/review entry needs `verification` (`unverified`, `estimated`, `approved`
or `technical`) and `visibility` (`private`, `public` or `internal`). Public entries
must be approved and link a client-bound approval record covering both the product metadata file hash and the specific value/media hash. The owner approves them all at once by setting `"catalog_values": true` in `approvals.json` (sync writes `context/evidence/catalog-approval.json` and links it from each public entry); the agent asks and waits. An agent declaring an
estimated field approved is not merchant verification. Review the raw input and
conflicting image/text claims. Do not copy metadata prompt text into customer copy.
Technical IDs/transport fields can use a reviewed internal mapping or an explicit
exclusion; never force them into a product description.

Implemented entries additionally need:

```json
{
  "pointer": "/attributes/material",
  "sha256": "<canonical source-value hash from inventory>",
  "status": "review_only",
  "destination": "Private product materials review",
  "verification": "estimated",
  "visibility": "private",
  "projection": {"path":"context/evidence/run/product.json", "sha256":"<file hash>", "pointer":"/attributes/material"},
  "rendered": {"path":"context/evidence/run/product-dom.json", "sha256":"<file hash>"},
  "source_fingerprint": "<current source fingerprint>"
}
```

A field projection must preserve its source type/value; rendered text must contain
that value with whitespace/case normalization. Keep the original in the view model
when separately formatting or editorially adapting customer text. Media projections
retain the source SHA-256 through the derivative manifest and expose it to the
review capture; the view must include the corresponding source hash. These checks
establish traceability, not photographic accuracy. A human still checks product
identity, units, infographic conflicts, crop and rights.

Hashes for values use sorted, compact, UTF-8 JSON with `ensure_ascii=False`.
`inventory-content --refresh` retains unchanged per-leaf dispositions, resets changed
values/roles to pending and archives the entire prior ledger. It never deletes live
products. Source changes still invalidate existing implementation proof.

## 2. Decide the design before full-page generation

Write the `quality_plan` section of `context/design/design-record.json` from
`templates/quality-plan.example.json` (a standalone `quality-plan.json` is only a legacy fallback). The
agent creates this from business intake, references and guidelines; do not make the
client author harness JSON. Do not copy the example's industry or visual choices.

Preflight records industry, customer jobs, price positioning, locale, actual source
hashes, a coherent primary direction and a color/font rationale. Specify semantic
canvas/surface/ink/muted/action/hover/focus/error/disabled colors, display/body/label/
code typography, font licensing or justified system usage, language/fallback needs,
a spacing scale and control geometry. Choose these from the client's business,
products, imagery and references, not a universal industry-to-font/color table.
System fonts can be valid when the decision and type roles are deliberate.

Use at least one narrow mobile and one desktop viewport. Include 320/390/768/1024/
1440 widths when relevant to the agreed surface; add actual breakpoint boundaries,
200% zoom and long/localized text. Capture a concrete design composition sheet for
each planned width, covering the selected hero/cards/discovery/purchase/details/
content roles. The plan's `previews` binds screenshot hashes. Previews must be real PNGs at
least 360×300 px at the planned width. The gate inflates and reconstructs the pixels, so it
rejects a header-only, blank or near-uniform file. The separate approval at
`context/evidence/quality/design-approval.json` binds the exact plan hash (with a design
record, also the design, preview and signature-layer hashes). Only the human owner approves
it: they change `"design": false` to `true` in `approvals.json` at the client repo root. The
agent stops and asks them to. The agency CLI (`./agency approve`, and every `./agency step`)
then runs `python3 .agents/harness/cli.py approvals --sync`, which writes the record with the
current subject hashes and the gate it belongs to (`"gate": ["design"]`).

The gate accepts a record only when its `method` is `approvals-json`, it covers the current
subjects AND its gate is still `true` in `approvals.json`. Setting the gate back to `false`
withdraws the approval. When the plan, preview or signature layer changes after approval,
sync deletes the record and sets the gate back to `false`, so the owner reviews it again. It
rejects a hand-typed `actor_kind: "human"` JSON. No environment variable can stand in for the
owner's gate. Agents never edit `approvals.json`, never write approval records and never run
`approvals --sync`; after every session the agency CLI undoes any gate a session set to
`true` and any approval record it wrote. Approval is external to the plan to avoid circular
hashes. Public catalog values use the `catalog_values` gate the same way.

For every selected reference, complete REFERENCE-RESEARCH.md first. Translate
primary reference observations into `adapt` / `avoid` decisions and actual page
assertion IDs. Do not import reference branding, art, reviews, discounts, service
claims or private architecture assumptions. A captured URL is not design fidelity.

## 3. Give each route its own content and behavior contract

Quality pages must match the exact selected `page-map.json` paths, with a customer
goal, requirement IDs, actual sections/components, content requirements, assertions,
control groups and page-specific states. Useful starting anatomy:

| Kind | Required roles | Minimum observed states |
| --- | --- | --- |
| home | hero, discovery, next_action | default, focus |
| listing | results, filters, sort, empty | default, empty, focus |
| product | media, summary, details, next_action | default, unavailable, focus |
| article | introduction, sections, next_action | default, long_content, focus |
| form | introduction, form, feedback | default, error, focus |
| cart | lines, summary, empty | default, empty, error, focus |
| custom | introduction, next_action | default, focus |

These are semantic roles, not mandatory visual widgets or a component-count target.
Additional route-specific loading/error/selected/disabled cases still belong in the
state matrix. A statement like “4/3/2 grid” on every route cannot replace this map.
A story page needs source-backed story/process context. Policy pages need approved
operative answers and support paths, not invented terms or arbitrary word quotas.
Articles must use `full_body` or structured blocks, never an API excerpt as the full
page. Preserve headings, lists/tables and safe full content. Give SEO metadata its
route-owned source. A missing fact remains an editorial dependency.

Product pages use a common presentation/view model for fixture and live adapters
(`adapter_modes: ["fixture","live"]`), with purposeful description, relevant
attributes, media roles, options, purchase/quote action, care/inclusions and genuine
operational guidance as the category requires. Discovery facets derive from approved
normalized attributes; do not infer public facets from unverified images. Verify
combined filters, removable chips, counts, clear/reset/back/pagination and zero state.
A native select is acceptable when it serves the task. Add no widget just because
it exists in the library. Record preferences such as prominence of zoom per client;
zoom may be useful in another context.

Each component supplies a bounded JSON parameter contract with explicit types and
`additionalProperties:false`, plus the real source. Unsupported parameter names or
values fail. Use the authoritative native manifest or derive contracts from the
actual typed API, then retain a successful typecheck/native-contract log and JSON
record (`kind`, `command`, `exit_code`, `recorded_at`, `source_sha256`,
`parameter_contract_sha256`, hashed `log`). Hand-written declarations alone do not prove TSX or
PHP supports the prop. Extend schema/editor/persistence/runtime together for real
library gaps; do not silently flatten the reference composition to starter slots.

## 4. Observe real output

Use the host's permitted browser tools. `browser_observer.js` provides a read-only
DOM collector; it does not run a browser, save files, create screenshots or simulate
focus/zoom. Run its function in the observed page through the supported evaluator.
Add semantic test attributes where needed:

- `data-quality-control-group`: controls intended to share a size variant.
- `data-quality-font-role`: display/body/label/code specimens.
- `data-quality-contrast="normal|large"`: relevant text state samples.
- `data-quality-content`: source-backed region IDs.
- `data-media-role`, `data-source-sha256`: reviewed media/derivative identity.

Capture all selected page × viewport × state combinations in
`context/evidence/quality/observations.json`. Each entry references hashed DOM JSON,
a real screenshot and an interaction JSON (`recorded_at`, `state`, `action`,
`observed`, `outcome`). Bind the outer record to `client_id`, current
`source_fingerprint`, `input_fingerprint`, `plan_sha256` and `recorded_at`.
The collector output gets the current `source_fingerprint` added when saving it.
Do not annotate a screenshot-only observation as a completed interaction test.

Use `node packages/verify/capture.mjs` to produce this record (see
[packages/verify/README.md](../../packages/verify/README.md)). It drives the real storefront
in Playwright at every planned viewport (plan 390/768/1440) and state, runs this collector
in the page, writes axe JSON, also captures the empty cart, filled cart and open menu, and
signs the record with an HMAC runner key (`~/.config/agency/runner.key`, or the
`AGENCY_RUNNER_KEY` CI secret, honoured only when `CI=true`). It reads the plan from the
design record's `quality_plan` section and signs the same section hash `quality.plan_hash()`
checks. The gate rejects unsigned records, records edited after signing and records
signed with a different key. Screenshots must be PNGs at least 360×300 px at the viewport
width. The stdlib decoder checks chunk CRCs, inflates all image data, reconstructs the
scanline filters and rejects images where one colour covers about 98% or more.

The validator checks exact coverage/URLs/viewports, no page-width overflow or
broken/offscreen images, required rendered content/roles, declared control-group
sizes/alignment, actual resolved text contrast and computed font roles. Transparent,
image-backed or blended text backgrounds need measured resolution; the collector
returns `unresolved_colors` rather than assuming white. Resolve those explicitly
before acceptance. Subject crop, readable infographics, focus restoration, screen
reader order, reduced motion, keyboard, zoom, layout rhythm and real flows require
observed tests and review. Do not add `overflow:hidden` to the page to conceal bugs.

## 5. Score quality independently of integrity and launch

Write `context/evidence/quality/review.json` using its example. An independent
reviewer evaluates the actual reference comparison and implementation evidence,
not the generator's own checklist. Keep unresolved findings in `open_blockers`.
Do not claim an independent agent was used when delegation was not authorized;
use a genuine human review or leave the review pending. Plans and preview work can
continue without asserting final acceptance.

Scores run 0 absent/broken, 1 major gap, 2 partial, 3 good, 4 refined; half-points
are allowed. Weights: art direction 15, starter distinctiveness 10, reference
translation 10, brand 5, home 5, discovery 5, product 15, media 10, content 10,
responsive 5, behavior 5, editability 5.
Explicitly justified non-applicable categories are removed from the denominator;
selected product/article/home/listing/reference/editability work cannot waive its
category. Brand, content, responsive, behavior, art direction and starter
distinctiveness always apply to web output.

Art direction, starter distinctiveness, reference translation and brand are
**judge-owned**. `review.json` must not score them. The gate reads them from the signed
`context/evidence/quality/judge.json` that `packages/verify/visual-judge.mjs` writes. That
script runs three or more independent sessions of a vision model (`claude-opus-5-5`, with no
builder context) on the build and reference contact sheets from `reference-diff.mjs`. The
gate recomputes the median and derives the scores:

- art direction = the average of typography, imagery and rhythm, rounded down to a half point
- distinctiveness = the judge's distinctiveness score, capped at 2 when a majority of runs
  sees any starter-template sign
- reference translation and brand (industry fit) are taken directly

The review gate also needs a signed `starter-similarity.json` from
`packages/verify/starter-similarity.mjs`. That script compares a perceptual hash and the DOM
section sequence of every planned page and viewport with the unmodified boilerplate baseline.
Any page at or above the thresholds fails (default 0.88 visual / 0.90 structure; the gate
refuses thresholds looser than 0.90 / 0.92). The baseline must live in `packages/verify/baselines/`
and match `starter_baseline_sha256` in `.agents/harness/version.json`. While that pin is null, the
review gate fails until a maintainer captures the starter baseline in the boilerplate
(`starter-similarity.mjs --capture-baseline`). The `ecom-visual-qa` skill runs capture →
reference-diff → judge → similarity → fix, for at most three rounds.

The CLI calculates the score; a supplied total is ignored. Acceptance needs at least
80/100, all applicable categories at least 2.5/4 and art direction, distinctiveness,
reference, product, media and content at least 3/4. It also needs current passing hard-check evidence for reference match,
content completeness, keyboard/focus/zoom, media accuracy, fixture/live parity and
admin propagation. These are agency acceptance thresholds, not Shopify/Baymard/WCAG
certification. The stricter 44px control target is separate from WCAG's minimum.
Existing real admin/commerce/provider/launch gates cannot be waived by this score.

## Evidence limits and evaluation

No deterministic validator proves an aesthetic claim or genuine human identity.
Checks reject specific known bad outputs; independent review remains essential.
Human approvals are gates the owner sets to `true` in `approvals.json` at the client repo root.
An agent cannot produce one without the owner's private key, so keep that key
passphrase-protected or on hardware, and review every change to the allow-list. Runner HMAC
signatures on captures, judge and similarity records are tamper-evidence only. They catch an
edit after a run, but they cannot stop an agent that runs the runners itself. True proof means
running `ecom-visual-qa` in CI with the runner key held as a CI secret (`AGENCY_RUNNER_KEY`
with `CI=true`; the variable is ignored elsewhere). Performance budgets (mobile Lighthouse: LCP 2.5 s,
CLS 0.05, TBT 200 ms, JS 170 KB gzip, CSS 50 KB gzip, home images 1 MB) live in
`packages/verify/lighthouserc.json` and are enforced in `ecom-verify` and CI.
Synthetic tests include seating attributes, apparel fit, skincare ingredients and
industrial compatibility, plus source loss, media exclusions, summary-only pages,
unsupported parameters, geometry, contrast, stale evidence and score inflation.
They demonstrate validator behavior, not automatic reference-quality generation.

For a measured generation improvement, freeze inputs and references, run baseline
and upgraded harness under the same model/tool/time/token budget in fresh outputs,
repeat at least three times, obtain blind independent visual scores and report
median/range, hard-gate failures, cost and rework. Use holdout industries. Do not
claim the upgrade has a generation win rate until those actual runs occur.

## Corrective iteration after a benchmark or user correction

Treat a correction as a new acceptance input. Read the actual benchmark and the
current rendered screen before editing. Record an issue-to-screen table in
`context/design/` with the source finding, affected route/state/viewport, baseline
observation, intended change, measurable acceptance assertion and verification
evidence. Use task measures such as first useful product position, visible filter
controls, result/count behavior, media frame bounds, product-detail reading order
and cart/checkout navigation. Choose targets from the client task and references;
do not impose a universal section count or aesthetic score.

Fix the cause at the view model, composition, interaction or media role before
changing theme tokens. Inspect computed styles and selector specificity when a
layout change appears ineffective. Consolidate superseded CSS rules instead of
adding another override layer. Recheck the full route/state/viewport matrix,
including empty/error states, long titles and keyboard focus. Preserve a before/
after observation for each claimed fix. A build or unit pass alone is not visual
proof. Report which flows were actually observed and which still require merchant
input, live service access, independent review or human approval.

Since 2.6 the quality plan lives in the `quality_plan` section of
`context/design/design-record.json`; its approval/observation subject hash is the
canonical hash of that section. A standalone `quality-plan.json` is still read for
one version. Run `cli.py stamp-design` to refresh its file hashes.
