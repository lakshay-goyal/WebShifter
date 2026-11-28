# email-kit contracts

Frozen in Wave 0. Every track builds against this file, the schemas in `kit/schemas/`, `kit/pipeline.json`,
the catalogue in `kit/catalogue/` and the fixture in `kit/test/fixtures/package/`. If something here blocks you,
stop and report it to the lead; do not change a schema, `package.json`, `pipeline.json` or another track's file.

## 1. Commands

Entry point: `node kit/cli.mjs <command> [subcommand] [options] [--json]`. A command is one file,
`kit/commands/<command>.mjs`, discovered by name. Subcommands are dispatched inside the file on `args._[0]`.

```js
export const meta = { summary: 'one line', usage: ['cmd sub --store <id>'], booleans: ['my-flag'] };
export async function run({ args }) {            // args = { _: positionals, flags: { store: 'x', all: true } }
  return { code: 0, summary: ['lines printed for a human'], data: { /* merged into --json output */ }, findings: [] };
}
```

- Never call `process.exit`, never print: return the result. `kit/cli.mjs` prints `summary` (or JSON) and sets the exit code.
- Throw `UsageError` (exit 3) or `EnvError(message, fixCommand)` (exit 2) from `kit/lib/cli.mjs`. Helpers: `need(args,'store')`, `listFlag(args,'only')`.
- Other commands are called in-process with `runCommand(['validate','content','--store',id])` → `{ code, summary, data, findings }`.
- Flags followed by a value are strings; flags in `meta.booleans` (plus `json, help, all, check, failed, force, quiet`) never take a value.
- Summaries are compact: counts, then at most a few dozen lines. Never print compiled HTML, page text or whole files.

Exit codes (blueprint §1.5, clarified): **0** no critical findings (warnings may be listed) · **1** at least one
critical finding, or a refusal · **2** environment problem · **3** usage error.

## 2. Findings

One shape everywhere (`kit/lib/findings.mjs`): build with `finding({ check, severity, area, artifact, location, message,
recommended_fix, owner_skill })`, return with `findingsResult(findings, { label, data })`.

- `artifact` is a POSIX path relative to the store directory (`templates/em_x/en/source.mjml`). `manifest record`
  refuses to record an artifact that has a critical finding whose `artifact` equals its path.
- `check` is the rule ID from the PRD (`WF-07`, `P-05`, `H-06`, `X-02`…) or `SCHEMA`. New IDs need a prefix that the PRD does not use.
- `severity`: `critical | warning | info`. `owner_skill` is the skill that must fix it.

## 3. Paths, environment, tests

- `kit/lib/paths.mjs`: `storeDir(id)`, `inStore(id, rel)`, `globStore(root, 'workflows/*.workflow.json')`, `walk`, `readJson`, `writeJson`.
  All writes go under `storeDir(id)`. `EMAILKIT_OUTPUTS_DIR` overrides the outputs root (tests, examples).
- `kit/lib/env.mjs`: `launchChromium()` (throws `EnvError`), `chromiumInstalled()`, `requirePython()` / `findPython()`.
- `kit/lib/hash.mjs`: `sha256`, `hashJson` (RFC 8785), `hashFile`, `hashDir`, `pointerGet`.
- `kit/lib/schema.mjs`: `validateDoc(doc, name)`, `validateFile(file, name)`.
- `kit/lib/mjml.mjs`: `compileMjml(source, { filePath, designDir })`, `THEME_INCLUDE`, `MJML_VERSION`. `filePath` must be a file that exists on disk (MJML rejects a missing path even when the source has no include).
- `kit/lib/theme.mjs`: `renderTheme(emailTokens)` → contents of `design/theme.mjml`.
- `kit/lib/placeholders.mjs`: `parsePlaceholders`, `resolvePlaceholders`, `lookupVariable`, `variablesUsed`, `contentStrings`, `ALLOWED_FILTERS`.
- `kit/lib/reserved.mjs`: `FOOTER_VARIABLES`, `BUILTIN_FACTS`, `TIER_BUDGET_BYTES`, `HTML_HARD_LIMIT_BYTES`, `STYLE_BLOCK_LIMIT_BYTES`, `COPY_ALLOWED_STATUSES`.
- Tests: `kit/test/<name>.test.mjs`, run with `cd kit && npm test` (node:test). Use `makeStore()` and `approveFixture()` from
  `kit/test/helpers.mjs`; each test gets its own temporary outputs directory. Put extra fixtures under `kit/test/fixtures/<your-track>/`.
  Do not modify `kit/test/fixtures/package/`.

## 4. Validation families and stage recording

`validate <family> --store <id>` runs schema validation on the family's files (`pipeline.json` → `families`) and then, if
`kit/lib/rules/<family>.mjs` exists, its semantic rules:

```js
// kit/lib/rules/workflows.mjs
export async function check({ store, root, files, load, pipeline, schemaInvalid }) { return [/* finding(...) */]; }
// files: store-relative paths of the family; load(rel) → parsed JSON or null; schemaInvalid: Set of files that failed schema
// (skip semantic rules for those). Rules must be pure: read only, no writes.
```

Families: `site, profile, tokens, plan, workflows, content, report, workbook, handoff, manifest`.

`manifest record --store <id> --stage <stage> [--only <ids>]` runs the stage's validators from `pipeline.json`
(`validate <family>` for every stage except templates, which uses `template lint`; `content lint` is the same rule set as `validate content` with an `--email` filter, so all deterministic content checks live in `kit/lib/rules/content.mjs`), then records every existing
artifact of the stage that has no critical finding: its hash and the hashes of its declared inputs. A stage with a
critical finding is recorded `failed`. `--failed --reason` records a failure explicitly. Stage status is computed:
`complete` only when every expected artifact is `current`.

Artifact states: `missing`, `unrecorded` (exists, never recorded), `modified` (edited since recorded), `stale_authoring`,
`stale_mechanical`, `blocked_on_approval`, `skipped` (optional and absent), `current`. Expected workflow and email
artifacts are expanded from `plan/email-plan.json` (`workflows` keys; `emails` keys × `languages`).

## 5. Canonical conventions

- IDs: `store_id` slug; `wf_<snake>`; `em_<scenario>_<n>`; `fact_<snake>`; events `object.action` from `kit/catalogue/events.json`.
- A workflow has exactly one `legal_class` and one trigger. A scenario with mixed classes or several trigger events is planned
  as several workflows (`plan.scenarios[id].workflow_ids`).
- Plan: `plan.workflows[wf].consent_by_market` is an object keyed by market; the workflow file's `consent.by_market` is an array.
- Variables: every value an email displays is declared in its workflow's `variables` (including `store.name`,
  `store.postal_address`, `unsubscribe_url`, `preferences_url`). Array variables list `items` with relative paths.
- Content `variables_used` = registry variables referenced by placeholders in any content string (subject, preview, blocks,
  `plain_text`; loop items collapse to their array) ∪ `source` of `line_items`/`product_row` blocks ∪ the path of each
  `conditional.if` ∪ `FOOTER_VARIABLES` of the footer elements. Sorted order is not required.
- Placeholders: only the neutral syntax in `kit/lib/placeholders.mjs`. Output is HTML-escaped by default.
- Facts in copy: a block that states a business fact carries `claims: [{ fact_id }]`; the fact must be `user_provided` or `verified`.
- Timestamps never appear in hashed canonical content except `captured_at` evidence stamps. Reports contain no timestamps.
- Email tokens: only `/layout` is an authoring input for templates. Everything else reaches templates through the theme.

### Theme class contract (`kit/lib/theme.mjs`)

Sources reference these `mj-class` names and write no literal colour, font or size. Names may be added, never renamed.

| Use | `mj-class` |
|---|---|
| Sections | `section`, `section-header`, `section-tight`, `section-band`, `section-footer`, `section-letter`, `section-cards` |
| Text (`mj-text`) | `h1`, `h2`, `h3`, `text`, `lead`, `small`, `muted`, `label`, `value`, `price`, `code`, `footer-text` |
| Buttons (`mj-button`) | `btn-primary`, `btn-secondary` |
| Images (`mj-image`) | `logo` (carries `src`, `alt` and height: write `<mj-image mj-class="logo" />`), `img`, `hero-img`, `thumb`, `card-img` |
| Other | `divider` (`mj-divider`), `spacer` (`mj-spacer`), `card` (`mj-column`), `motion-fade` |
| Raw HTML classes | `ek-link`, `ek-footer-link`, `ek-wordmark`, `ek-table`, `ek-cell-label`, `ek-cell-value`, `ek-cell-thumb`, `ek-thumb-img`, `ek-note`, `ek-vml-btn`, `ek-vml-btn-cell` |

Where a class cannot reach (VML attributes inside `mj-raw`), a source writes `ek-theme(<key>)`; the theme publishes the
values in an `ek-theme-values` comment and the build substitutes them. Therefore anything that compiles a source calls
`compileSource()` in `kit/lib/template.mjs`, never `compileMjml()` directly.

Each class also sets the CSS hook `ek-<name>` that the theme's dark-mode rules target. Every source includes the theme with
exactly `<mj-include path="../../../design/theme.mjml" />` inside `mj-head` (`THEME_INCLUDE`).

## 6. Ownership

| Track | Owns (create/edit) |
|---|---|
| Lead | `kit/cli.mjs`, `kit/package.json`, `kit/pipeline.json`, `kit/schemas/**`, `kit/catalogue/**`, `kit/lib/{cli,paths,hash,schema,manifest,findings,env,mjml,placeholders,reserved}.mjs`, `kit/commands/{init,setup,manifest,validate,migrate}.mjs`, `kit/test/{helpers.mjs,core.test.mjs,placeholders.test.mjs,fixtures/package/**}`, `kit/scripts/**`, `kit/CONTRACTS.md`, `AGENTS.md`, `README.md`, `skills/ecommerce-email-automation/**` |
| A — site and design | `kit/commands/{snapshot,tokens}.mjs`, `kit/lib/{snapshot,tokens}*.mjs`, `kit/lib/rules/{site,profile,tokens}.mjs`, `kit/test/{snapshot,tokens,profile}*.test.mjs`, `kit/test/fixtures/{store-b1,track-a}/**`, `skills/{website-analyzer,business-discovery,design-system-extractor}/**`, `evals/{website-analyzer,business-discovery,design-system-extractor}/**` |
| B — plan and workflows | `kit/commands/{workflow,content}.mjs`, `kit/lib/{workflow,content}*.mjs`, `kit/lib/rules/{plan,workflows,content}.mjs`, `kit/test/{plan,workflow,content}*.test.mjs`, `kit/test/fixtures/track-b/**`, `skills/{email-strategy-planner,email-workflow-generator,email-copywriter}/**`, `evals/{email-strategy-planner,email-workflow-generator,email-copywriter}/**` |
| C — templates | `kit/commands/template.mjs`, `kit/lib/template*.mjs`, `kit/lib/theme.mjs` (class names may only be added), `kit/test/template*.test.mjs`, `kit/test/fixtures/track-c/**`, `skills/email-template-builder/**`, `evals/email-template-builder/**` |
| D — audit and workbook | `kit/commands/{audit,workbook,links}.mjs`, `kit/lib/{audit,workbook,links}*.mjs`, `kit/lib/rules/{report,workbook}.mjs`, `kit/workbook/**`, `kit/schemas/{workbook-model,review-log}/**` (new schemas only), `kit/test/{audit,workbook,links}*.test.mjs`, `kit/test/fixtures/track-d/**`, `skills/{email-quality-auditor,excel-report-builder}/**`, `evals/{email-quality-auditor,excel-report-builder}/**` |
| E — handoff | `kit/commands/handoff.mjs`, `kit/lib/handoff*.mjs`, `kit/lib/transpile*.mjs`, `kit/adapters/**`, `kit/lib/rules/handoff.mjs`, `kit/test/{handoff,transpile,adapter}*.test.mjs`, `kit/test/fixtures/track-e/**`, `skills/integration-handoff/**`, `evals/integration-handoff/**` |

### Shared test stores (`kit/test/helpers.mjs`)

- `makeStore()` — the base fixture (profile, snapshot, tokens, theme, plan, two workflows, three content files), nothing recorded.
- `makeFullStore()` — the same, taken through site → templates with the real commands: templates built, stages recorded,
  profile and plan gates approved. `{ report: true }` adds a clean validation report; `{ release: true }` also marks the
  release gate approved.
- `reportCovers(root)` — the definition of the validation report's `covers`: every file matched by the declared inputs of
  `reports/validation-report.json` in `pipeline.json`, hashed with `hashFile`.
- `templateStore({ extended: true })` in `kit/test/fixtures/track-c/store.mjs` — adds a welcome workflow with a T3 and a T4 email.

## 7. Decisions recorded in Wave 0

1. MJML includes are enabled with `ignoreIncludes: false` plus `includePath` (verified on mjml 5.4.1); the PRD's `allowIncludes` does not exist.
2. Exit code 1 means a critical finding exists. Warnings are listed but do not fail a command; otherwise a warning-only rule such as WF-14 would make a stage unrecordable.
3. Two extra artifact states: `unrecorded` and `skipped`.
4. `plan/email-plan.json` depends on selected profile fields (model, platform, markets, languages, consent, requirements, integrations, design direction), not on `/facts` or `/voice`, so that a fact change re-opens only the copy that cites it (PRD §17.4 example 3).
5. The validation report's inputs are `mechanical`. Review-pass findings (`REV-*`) are kept across re-runs while the reviewed content hash is unchanged.
6. The profile's `approval` field is informational and excluded from hashes; the manifest is the authority.
7. XlsxWriter lives in `kit/.venv` (created by `setup`); `findPython()` locates it.
8. Stage order printed by `manifest plan` puts `site` before `discovery`, because the profile uses snapshot facts.
9. Event availability not recorded in the PRD for a platform is `unknown` in the catalogue, never guessed.
10. `templates/…/source.mjml` also depends (authoring) on `/logo/src` of the email tokens: a newly hosted logo switches the header from wordmark to image.
11. The 3:1 button-boundary contrast is a warning (TOK-07), not critical: on the fixture's dark palette a fill that passes it fails the 4.5:1 text contrast.
12. `date: "<format id>"` accepts `short`, `medium`, `long`, `full`, `time`, `datetime`. Array `items` need not declare `context` or `required`.
13. Wave 2 check-ID families: `AUD-*` (audit), `RPT-*` (report), `WB-*` (workbook), `HO-*` (handoff), `REV-*` (model review pass). The full catalogue is `skills/email-quality-auditor/references/check-catalogue.md`.
14. The validation report's `covers` is defined by `reportCovers()` in `kit/lib/audit.mjs`. An email without a current review record carries an `AUD-04` warning, so nothing is plain `ready` until the review pass is recorded with `audit review`.
15. The workbook model also reads `previews/` and `handoff/*/variable-mapping.json` (declared as mechanical inputs), so the workbook is rebuilt after handoff.
16. Handoff: adapters are pure file producers (`kit/adapters/`); there is no push command. Guide files completed by the skill survive a rebuild. `capability-gaps.json` is an extra machine-readable file beside the PRD §21.4 list. Klaviyo payloads are drafts in the toolkit's own envelope because the PRD records the endpoints but not the request bodies.
17. The transactional footer shows only the elements in the content file's `footer.elements`; the T1 skeleton carries sender identity alone.
18. Plugin runtime target: `kit/lib/runtime-profile.mjs` (RT-* rules) reads `agents/contracts/email/runtime-profile.v2.json` (override with `EMAILKIT_RUNTIME_PROFILE`); `kit/lib/runtime-render.mjs` is the reference renderer for `render-vectors.json`; `kit/lib/plugin-bundle.mjs` assembles `agency-email-bundle/v1` with `meta.package_revision` = sha256 of the canonical JSON without `meta`. `export-plugin` writes `<store>/export/agency-email-bundle.json` (mode 0600); `build` is the headless path (signed approvals file, `kit/lib/approvals.mjs`, key `EMAILKIT_APPROVAL_KEY`). The plan's optional `runtime_profile` turns on PLAN-13 and P-09; scenario decision `blocked_on_runtime` and derivation `inactive_days` / `unengaged_days` are additive schema 1-0-0 fields.
