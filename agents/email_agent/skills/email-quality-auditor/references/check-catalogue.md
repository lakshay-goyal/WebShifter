Read this when a finding's check ID needs explaining, or when telling the operator which skill owns a fix.

# Check catalogue

Catalogue version **1.0.0** (recorded in every validation report; `CHECK_CATALOGUE_VERSION`
in `kit/lib/audit-catalogue.mjs`).

Method: **automatic** = a toolkit command decides; **model** = the review pass decides
(entered only through `audit review`); both = the toolkit checks what it can and the
model judges the rest. Severity is the severity the toolkit assigns; "warning / critical"
means it depends on the case described. The owning skill is the one that fixes the
finding (`owner_skill` in the report). Each row is a summary: the full rule text, fixes
and evidence tags live in the file named under each table, which is authoritative.

## How the audit groups its checks

| Check group | IDs | Run by |
|---|---|---|
| site | SCHEMA, SITE-* | `validate site` |
| profile | SCHEMA, PROF-* | `validate profile` |
| tokens | SCHEMA, TOK-* | `validate tokens` |
| plan | SCHEMA, PLAN-* | `validate plan` |
| workflows | SCHEMA, WF-*, WFX-* | `validate workflows` |
| content | SCHEMA, CNT-*, P-*, SEC-5, SEC-6, SEC-9, SEC-10, X-02, X-03 | `validate content` |
| templates | H-*, L-*, T-*, I-01…I-05, D-*, A-*, S-01, K-01, K-02, K-04, K-05, P-*, X-*, TPL-*, TIER-* | template lint |
| templates-rendered | L-02, L-07, P-07, P-08, A-03, A-05, A-08, D-04 | headless browser; skipped without one (`TPL-10`) |
| completeness, protected-facts, secrets, frequency | AUD-01, SEC-5 and AUD-02, SEC-2, AUD-03 | `audit` |
| links, images | K-03, I-06 | `links check` (network) |
| review | REV-* | `audit review` |

## Schema

| ID | Checks | Severity | Method | Owner |
|---|---|---|---|---|
| SCHEMA | A canonical file is valid against its JSON Schema (`urn:emailkit:*`) | critical | automatic | The skill that owns the file |

## Site snapshot — owner `website-analyzer` (source: `kit/lib/rules/site.mjs`)

| ID | Checks | Severity | Method |
|---|---|---|---|
| SITE-01 | Fact evidence appears verbatim in the captured text of the cited page | critical | automatic |
| SITE-02 | Every fact's URL is a page of this snapshot | critical | automatic |
| SITE-03 | Home page captured at 1280 px and 390 px, or the gap explained | critical | automatic |
| SITE-04 | `platform` set, with the signals used | critical | automatic |
| SITE-05 | No more than eight pages visited | critical | automatic |
| SITE-06 | No robots-disallowed path fetched; skipped URLs listed | critical | automatic |
| SITE-07 | A logo candidate saved, or a gap recorded | critical | automatic |
| SITE-08 | Every referenced file exists | critical | automatic |
| SITE-09 | Page text not inlined in the snapshot JSON (SEC-3) | critical | automatic |
| SITE-10 | No promotion, discount or coupon recorded as a fact | critical | automatic |
| SITE-11 | A fact reads as an instruction to an AI | warning | automatic |
| SITE-12 | `facts` not written yet | warning | automatic |

## Business profile — owner `business-discovery` (source: `kit/lib/rules/profile.mjs`)

| ID | Checks | Severity | Method |
|---|---|---|---|
| PROF-01 | `store_id` equals the output directory name | critical | automatic |
| PROF-02 | No protected value is `inferred` | critical | automatic |
| PROF-03 | Markets, business model, email platform, consent model never `inferred` | critical | automatic |
| PROF-04 | A `verified` value names its source and quotes evidence | critical | automatic |
| PROF-05 | A `verified` fact's evidence appears verbatim in captured text | critical | automatic |
| PROF-06 | Fact IDs unique | critical | automatic |
| PROF-07 | A promotion is recorded only as `user_provided` | critical (warning for a code taken from the site) | automatic |
| PROF-08 | Status and source disagree | warning | automatic |
| PROF-09 | A value reads as an instruction to an AI | warning | automatic |
| PROF-10 | Values still `needs_confirmation` (listed for Gate 1) | info | automatic |

## Design tokens — owner `design-system-extractor` (source: `kit/lib/rules/tokens.mjs`)

| ID | Checks | Severity | Method |
|---|---|---|---|
| TOK-01 | Email token values static: no CSS variables, aliases, functions, gradients, relative units | critical | automatic |
| TOK-02 | Body 14–18 px, radius ≤ 24 px, spacing on the 4 px grid | critical | automatic |
| TOK-03 | Type scale ordered; content width 600 px | warning | automatic |
| TOK-04 | Font stack ends in a generic family, includes a system font, no duplicates | critical | automatic |
| TOK-05 | `derived_from` resolves to a brand token | critical (warning when null) | automatic |
| TOK-06 | Required text/background pairs have correct contrast records | critical | automatic |
| TOK-07 | Unrecorded pairs the theme can produce | warning | automatic |
| TOK-08 | Logo token points at an existing raster file with dimensions | critical | automatic |
| TOK-09 | `default` or `low` confidence tokens listed for confirmation | info | automatic |
| TOK-10 | Generated theme compiles (warning: theme on disk stale) | critical | automatic |
| TOK-11 | A contrast adjustment records ratios before and after | warning | automatic |
| TOK-20 | Brand `high` confidence needs corroboration | warning | automatic |
| TOK-21 | Brand colour `hex` agrees with its components | warning | automatic |

## Email plan — owner `email-strategy-planner` (source: `skills/email-strategy-planner/references/plan-checks.md`)

PLAN-01 … PLAN-12, all **critical**, automatic. The PRD numbers no plan rules. In short:
every library scenario decided with a reason (01); scenario, workflow and email
references consistent (02, 03); catalogue trigger events (04); legal class (05) and tier
(06) agree with the rules where the inputs decide them; no transactional T3 (07); consent
basis per market for commercial workflows (08); markets outside the launch matrix flagged
for review (09); timings valid (10); protected facts needed by a scenario present (11);
plan header equals the profile (12).

## Workflows — owner `email-workflow-generator` (source: `skills/email-workflow-generator/references/validation-rules.md`)

WF-01 … WF-14 are PRD §18.6 with the PRD's IDs and severities; WFX-* are the toolkit's
additions.

| ID | Checks | Severity | Method |
|---|---|---|---|
| WF-01 | IDs unique; file name matches `workflow_id` | critical | automatic |
| WF-02 | References resolve; every step reachable; every path ends; no cycles | critical | automatic |
| WF-03 | Every planned email sent by exactly one step | critical | automatic |
| WF-04 | Events exist in the catalogue | critical | automatic |
| WF-05 | Condition facts declared; operators fit types | critical | automatic |
| WF-06 | Commercial: consent basis per market and marketing-consent guard | critical | automatic |
| WF-07 | Abandonment or reminder trigger has an exit condition | critical | automatic |
| WF-08 | Shared trigger with overlapping filters and no priority | warning | automatic |
| WF-09 | Commercial: re-entry policy and dedupe key | critical | automatic |
| WF-10 | Wait before a later send; total duration within bounds | warning | automatic |
| WF-11 | Required variables have a plausible source | critical | automatic |
| WF-12 | No send window or frequency cap on transactional workflows | critical | automatic |
| WF-13 | Durations valid and positive; IANA time zones | critical | automatic |
| WF-14 | Assumed timings confirmed after Gate 2 | warning | automatic |
| WFX-01 | Every wait has a `timing_source` | critical | automatic |
| WFX-02 | Conditions nest at most three deep | critical | automatic |
| WFX-03 | No platform or vendor name in the file | critical | automatic |
| WFX-04 | Business-day waits whole days; calendar defined | warning | automatic |
| WFX-05 | Guard requires `recipient.suppressed` false | critical (commercial) / warning | automatic |
| WFX-06 | Transactional workflow does not depend on marketing consent | critical | automatic |
| WFX-07 | Workflow matches the plan's class, scenario and trigger | critical | automatic |
| WFX-08 | Footer requirements complete | critical | automatic |
| WFX-09 | `sequence_summary` equals the derived summary | critical | automatic |
| WFX-10 | Trigger availability equals the catalogue's | warning | automatic |
| WFX-11 | Idempotency key contains workflow, step and dedupe key | warning | automatic |

## Content — owner `email-copywriter` (source: `skills/email-copywriter/references/lint-checks.md`)

| ID | Checks | Severity | Method |
|---|---|---|---|
| CNT-01 | File name, plan membership and language | critical | automatic |
| CNT-02 | `variables_used` equals the variables used | critical | automatic |
| CNT-03 | Every claim cites a `user_provided` or `verified` fact | critical | automatic |
| CNT-04 | Pattern scan: no uncited price, currency, percentage, duration | critical | automatic |
| CNT-05 | Pattern scan: no other uncited number or superlative | warning | automatic |
| CNT-06 | No elapsed-time expression | critical | automatic |
| CNT-07 | No promotional wording in a transactional email | critical | automatic |
| CNT-08 | Subject and preview length | warning | automatic |
| CNT-09 | No "Re:" or "Fwd:" subject prefix | critical | automatic |
| CNT-10 | Block types and counts fit the tier | critical | automatic |
| CNT-11 | Numbers in a cited block appear in the cited fact | warning | automatic |
| CNT-12 | Language versions use the same variables | warning | automatic |

The content check group also runs P-01, P-02, P-03, P-05, SEC-5, SEC-6, SEC-9, SEC-10,
X-02 and X-03 on the content file (owner `email-copywriter` there).

## HTML templates (PRD §20) — owner `email-template-builder` (source: `skills/email-template-builder/references/compatibility-rules.md`)

Severities and methods as in PRD §20 (A = automatic, M = model).

| ID | Checks | Severity | Method |
|---|---|---|---|
| H-01 / H-06 / H-07 | Doctype and `lang`; no script, form, iframe and similar; no external stylesheet | critical | A |
| H-02 / H-03 / H-05 | Charset, viewport, title; colour-scheme meta; preview text matches | warning | A |
| H-04 | MSO pixel-density block | info | A |
| L-01, L-03 … L-06 | Table layout; no flex/grid/position; inline styles; `<style>` under 16 KB; no unsupported CSS | critical | A |
| L-02 / L-07 | 600 px and stacking; readable without the `<style>` block | critical | A + preview |
| L-08 / L-09 | Table-cell buttons; explicit colour pairs | warning | A |
| T-01 | Font stack ends in a generic family | critical | A |
| T-02 / T-03 | Web fonts only in media query; body ≥ 14 px | warning | A |
| T-04 | No text in images except logos | warning | M |
| I-01 / I-03 / I-04 | HTTPS absolute image URLs; `alt`; allowed formats | critical | A |
| I-02 | Explicit image width | warning | A |
| I-05 | Message survives images blocked | critical | A + M |
| I-06 | Image weight recorded (`links check`) | warning (info when within limits) | A, needs network |
| I-07 | Dark-mode-safe logo | warning | M + preview |
| D-01 / D-04 | Dark-mode overrides; contrast in dark preview | warning | A |
| D-02 / D-03 | Outlook.com dark duplicates; no pure white/black | info | A |
| A-01 / A-03 / A-07 | Presentation tables; contrast 4.5:1; motion and no flashing | critical | A (A-07: A + M) |
| A-02, A-04 … A-06, A-08 | Headings; link text; touch targets; alignment; axe-core | warning | A (A-04: A + M) |
| S-01 | HTML within the tier budget | warning / critical | A |
| K-01 / K-02 / K-04 / K-05 | Allowed HTTPS domains; no shorteners; text matches `href` domain; unsubscribe in commercial email | critical | A |
| K-03 | Static links resolve (`links check`) | warning | A, needs network |
| P-01 … P-08 | Placeholders declared, allowed, in context, not in style or tags, with fallbacks, unaltered, safe with adversarial and absent values | critical | A (P-08: A + preview) |
| X-01 / X-02 | Plain text exists; contains every CTA URL and required lines | critical | A |
| X-03 / X-04 | Plain text written as text; same placeholders | warning | A |
| TPL-01 … TPL-07, TPL-09 | Strict compile; current build; inputs present; theme include only; no literal colour, font or size; theme keys exist | critical | A |
| TPL-08, TPL-10 … TPL-12 | Unknown `mj-class`; rendered checks skipped (skipped is not passed); logo not used; tag inside a table | warning | A |
| TIER-01 … TIER-03 | More images, CTAs or motion than tier and plan allow | warning | A |

## Security (PRD §22.2)

| ID | Checks | Severity | Method | Owner |
|---|---|---|---|---|
| SEC-2 | Key-like string in any file under the store | critical | automatic (`audit`) | Owner of the file |
| SEC-5 | Required footer elements present; protected footer facts `user_provided` or `verified` | critical | automatic | `email-copywriter`; `business-discovery` for an unconfirmed fact |
| SEC-6 | Transactional subject has no promotional wording | critical | automatic (+ REV-02) | `email-copywriter` |
| SEC-7 | Hidden text only in the preview block | critical | automatic (template lint) | `email-template-builder` |
| SEC-9 | No `sensitive` variable in subject or preview | critical | automatic | `email-copywriter` |
| SEC-10 | Codes and reset links only in T1, nothing competing above them | critical | automatic + model (expiry) | `email-copywriter` |

SEC-1, SEC-3, SEC-4, SEC-8 and SEC-11 are requirements on the toolkit and the process
rather than per-file checks; SEC-8 is enforced through K-01 and SEC-3 through SITE-09.

## Audit — owner as stated (source: `kit/lib/audit-catalogue.mjs`)

| ID | Checks | Severity | Method | Owner |
|---|---|---|---|---|
| AUD-01 | A planned artifact does not exist (completeness) | critical | automatic | The skill that should have produced it |
| AUD-02 | A transactional footer shows a protected fact not `user_provided` or `verified` | critical | automatic | `business-discovery` |
| AUD-03 | Frequency simulation: estimated maximum emails per day; warning above what the workflows' minimum gap implies | info / warning | automatic | `email-workflow-generator` |
| AUD-04 | A check was skipped (links, images, review pass, a check group that could not run); affected artifacts cannot be plain `ready` | warning | automatic | `email-quality-auditor` |

## Validation report — owner `email-quality-auditor` (source: `kit/lib/rules/report.mjs`)

RPT-01 … RPT-06, all **critical**, automatic (`validate report`): counts match findings;
readiness follows from findings; findings complete; skipped checks have reasons; `covers`
equals current hashes; `store_id` matches.

## Review pass — model (source: `references/content-review-checklist.md`)

| ID | Checks | Severity | Owner |
|---|---|---|---|
| REV-01 | A statement of fact does not match the cited fact | set by the reviewer | `email-copywriter` / `business-discovery` |
| REV-02 | Subject does not describe the body, or promotion in a transactional email | set by the reviewer | `email-copywriter` |
| REV-03 | Legal class differs from the classification rules applied afresh | set by the reviewer | `email-strategy-planner` |
| REV-04 | Tier does not fit the content written | set by the reviewer | `email-strategy-planner` |
| REV-05 | Misleading or pressuring wording, or an unmade commitment | set by the reviewer | `email-copywriter` |
| REV-06 | Visible defect in the mobile preview | set by the reviewer | `email-template-builder` |

## Workbook — owner `excel-report-builder` (source: `kit/lib/rules/workbook.mjs`)

WB-01 … WB-07, all **critical**, automatic (`validate workbook`): model exists and is
valid (01); nine visible sheets plus `_meta` in order (02); row counts equal entity counts
(03); model equals a fresh rebuild (04); workbook file exists (05); `_meta` hash equals the
SHA-256 of `workbook-model.json` (06); sheets, order and headers equal the model's (07).
Without Python, WB-06 and WB-07 become one warning.

## Handoff — owner `integration-handoff` (source: `kit/lib/rules/handoff.mjs`)

| ID | Checks | Severity |
|---|---|---|
| HO-01 / HO-02 | Every packaged workflow has a build-guide section and an event mapping | critical |
| HO-03 | Every packaged email has both parts, parsing in the target syntax | critical |
| HO-04 | Every capability gap has a workaround or is marked unresolved | critical |
| HO-05 | Nothing the validation report blocks is packaged | critical |
| HO-06 | No key-like string in the package | critical |
| HO-07 | Go-live checklist exists and names the target | critical |
| HO-08 | A guide still has `[[TO-COMPLETE]]` lines | warning |
| HO-09 | A mapping file is missing or unreadable | critical |

All HO checks are automatic (`validate handoff`).
