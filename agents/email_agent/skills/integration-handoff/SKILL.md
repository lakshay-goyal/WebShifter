---
name: integration-handoff
description: Prepares a deployment handoff package for a chosen target — Shopify, WooCommerce, Klaviyo and other email platforms, or a custom or headless storefront — from validated canonical workflows and templates, including templates transpiled to the target's placeholder syntax, event and variable mappings, a step-by-step build guide or API payloads, capability gaps, required headers and a go-live checklist. Use after an email package has passed audit and needs to be deployed or mapped to a platform.
compatibility: Requires the email-kit toolkit in kit/ (Node.js 22.22+). No network access or credentials needed; pushing to a platform happens only on explicit operator request.
metadata:
  version: "1.0.0"
  stage: handoff
  short-description: Package workflows and templates for a target platform
---

# Integration handoff

## Purpose

Turn the approved, audited email package into a handoff folder an integrator can work
from on one target platform: transpiled templates, mappings, payloads where the target
has an API, and guides that make every gap and every manual step explicit. The toolkit
writes the deterministic parts; this skill completes the human-facing guides. Nothing
here sends email, runs a workflow or contacts a platform.

## When to use

- The release gate is approved and the operator names a target to deploy to.
- The operator asks for an export-only package for a target, or changes the target.
- A second target is wanted for the same store (each target gets its own folder).

Do not use to fix workflows, copy or templates (`email-workflow-generator`,
`email-copywriter`, `email-template-builder`), to audit the package
(`email-quality-auditor`), or to push anything to a platform (see Never).

## Inputs

| Input | Required | Path |
|---|---|---|
| Release approval (Gate 3) | Yes | `outputs/<store_id>/manifest.json` (checked by preflight) |
| Current validation report | Yes | `outputs/<store_id>/reports/validation-report.json` |
| Canonical workflows | Yes | `outputs/<store_id>/workflows/*.workflow.json` |
| Compiled templates and plain text | Yes | `outputs/<store_id>/templates/<email_id>/<lang>/email.html`, `email.txt` |
| Business profile | Yes | `outputs/<store_id>/business-profile.json` (sender, commerce platform) |
| Target name | Yes | The operator: `klaviyo`, `shopify`, `custom-storefront`, `generic`, or any other lower-case name |
| Runtime preference (custom storefront) | Optional | The operator: hosting already in use, preferred runtime |

## Outputs

`outputs/<store_id>/handoff/<target>/`, written by `handoff build` and completed here:

- `templates/<email_id>/<lang>/email.<ext>` and `email.txt` — transpiled; never hand-edited
- `event-mapping.json`, `variable-mapping.json`, `capability-gaps.json` — generated; never hand-edited
- `payloads/` — Klaviyo only; generated; never hand-edited
- `README.md`, `build-guide.md`, `capability-gaps.md`, `headers.md`, `go-live-checklist.md` — guide skeletons the toolkit writes; this skill completes them

Write nothing outside `outputs/<store_id>/handoff/<target>/`.

## Procedure

### 1. Preflight

    node kit/cli.mjs manifest status --store <store_id> --stage handoff

It must say `Ready to run: yes` with `release — approved`. If the release gate is not
approved, or the validation report is missing or stale, stop: the audit
(`email-quality-auditor`) and the release approval come first. Never approve a gate.

### 2. Pick the target and open only its reference

| Target named by the operator | Toolkit adapter | Reference to open |
|---|---|---|
| `klaviyo` | klaviyo | `references/klaviyo.md` |
| `shopify` | shopify | `references/shopify.md` |
| `custom-storefront` (Next.js, headless, delivery-only provider) | custom-storefront | `references/custom-storefront.md`; also `references/runtime-options.md` |
| `woocommerce` | none — falls back to the generic package | `references/woocommerce.md` |
| `generic` or any other name | generic (fallback for unknown names) | `references/generic.md` |

Target names are lower-case letters, digits and hyphens; they become the folder name.
Read the "Verified on" line of the reference: if that date is more than 90 days before
today, warn the operator that the target's documentation may have changed.

### 3. Check

    node kit/cli.mjs handoff check --store <store_id> --target <target>

It writes nothing. Read: the adapter line (or the statement that no adapter exists and
the generic package is used), every gap per workflow, every excluded workflow and email,
and any `note: handoff build would refuse` line. For each gap, decide the workaround from
the target reference; never alter a canonical workflow to make a gap disappear.

### 4. Build

    node kit/cli.mjs handoff build --store <store_id> --target <target>

It refuses (exit 1, nothing written) unless the release is approved and the report is
current. On success it prints `Network calls: 0`. It replaces `templates/`, `payloads/`
and the JSON files on every run. A guide is rewritten only while it still holds its
generated body; once completed it is reported as `kept (edited since generated, not
overwritten)`. If a kept guide no longer matches the package (a workflow or email was
added or removed), copy out the completed text, delete that guide, run the build again
and carry the still-valid text into the fresh skeleton.

### 5. Complete the guides

Every place to complete is a line starting with `[[TO-COMPLETE]] `. Replace each such
line with the finished text; the marker must not remain. Use the target reference for
platform terms and keep its evidence tags ([V], [U], [A], [R]) and source IDs on every
platform statement you copy. Where the reference says "not recorded — integrator to
confirm", write exactly that; never fill the gap from memory.

- **`capability-gaps.md`.** Each gap has a `### <gap id> — <kind>` section. Leave the
  heading. Keep, replace or add exactly one line `- Workaround: <text>` (from the target
  reference, with its tag) or `- Status: unresolved` when the reference offers none. A gap
  the adapter marks unresolved, such as a wait beyond the target's maximum delay, stays
  unresolved unless the reference documents a workaround (for example, a split into two
  automations); then say what the integrator builds. Never edit `capability-gaps.json`.
- **`build-guide.md`.** For each workflow section, numbered steps in the target's own
  terms using the exact values the section already lists (trigger, entry filter, guard,
  exit conditions, each wait, each send with its template file, subject and preview text,
  consent, re-entry, send window, frequency). Mark each step manual or automated. Name
  each gap by its ID at the step it affects. Values the reference marks unmapped stay
  "unmapped — integrator to supply".
- **`headers.md`.** How the target sets From, Reply-To and the unsubscribe headers, and
  which ones the integrator or sending code must add; one-click unsubscribe applies to
  every commercial email. If the target does not escape output (see `escapes_by_default`
  and `sending_code_must_escape` in `variable-mapping.json`), list those variables here
  and in the build guide as values the sending code must escape.
- **`go-live-checklist.md`.** Keep the generated items; add the target's items from its
  reference: how test sends and the exit-path test are run there, the adversarial-data
  send for escaping, and where draft or paused state is set. Keep the mailbox-provider
  authentication, complaint-rate and unsubscribe requirements [V][DL-11][EM-30][EM-31]
  as items; their thresholds are not in the references — integrator to confirm.
- **`README.md`.** Order of work for the integrator and what the target automates versus
  what is manual, from the reference. For the generic fallback, keep the plain statement
  that no adapter exists for the target.

Never hand-edit transpiled templates, mappings or payloads. If a template is rejected by
the transpiler (listed under `rejected_templates`), report it; do not write an
approximation.

### 6. Validate

    node kit/cli.mjs validate handoff --store <store_id>

Fix critical findings in the guides and re-run, at most three rounds. Rules are listed
under Validation. A finding about a template, mapping or payload is not fixed here: report
it and name the owning skill.

### 7. Record and report

    node kit/cli.mjs manifest record --store <store_id> --stage handoff --target <target>

Report in three to six lines: target and adapter (or the fallback statement), workflows
and emails packaged, excluded artifacts and why, gaps left unresolved, and that nothing
was pushed.

### Never

- Contact a platform, call any API, or send email. This toolkit has no push command. A
  push needs a separate explicit operator request in that session and is handled outside
  this toolkit under the conditions in `references/push-policy.md`.
- Write credentials, API keys or tokens into any file, or ask the operator to paste them
  into one.
- Hand-edit `templates/`, `payloads/`, `event-mapping.json`, `variable-mapping.json` or
  `capability-gaps.json`, or alter a canonical workflow to fit a target.
- Emit an approximation of a construct the transpiler reports as inexpressible.
- Put an excluded (blocked) workflow or email back into the package.
- State a platform fact, limit, name or timing that the target reference does not record.

## Validation

`validate handoff` must report no critical finding. It scans every `handoff/<target>/`
folder of the store.

| Rule | Severity | Checks |
|---|---|---|
| HO-01 | critical | Every packaged workflow has a section naming its ID in `build-guide.md` |
| HO-02 | critical | Every packaged workflow has an entry with its trigger event in `event-mapping.json` |
| HO-03 | critical | Every packaged email has `email.<ext>` and `email.txt`, both parsing in the target syntax |
| HO-04 | critical | Every gap has a workaround or status unresolved, and its `### <gap id>` section in `capability-gaps.md` has a `- Workaround: …` or `- Status: unresolved` line |
| HO-05 | critical | No artifact blocked in the validation report is in the package |
| HO-06 | critical | No key-like string in any file of the package |
| HO-07 | critical | `go-live-checklist.md` exists and names the target |
| HO-08 | warning | A guide still has `[[TO-COMPLETE]]` lines |
| HO-09 | critical | A mapping or gap JSON file is missing or unreadable |

HO-08 is a warning to the toolkit but not to this skill: the stage is not done while any
marker remains.

## Failure handling

| Situation | What to do |
|---|---|
| Release not approved, or report missing or stale (`handoff build` refuses) | Stop; name `email-quality-auditor` and the release gate |
| Target has no adapter | Build the generic package; say plainly that no adapter exists for the target and that the package is generic |
| Transpiler rejects a template | List the template and construct; propose a content-level change through `email-copywriter`, or rendering in the sending code |
| Platform limit exceeded (for example a wait beyond the maximum delay) | Keep the gap; give the reference's documented workaround or mark it unresolved; never change the canonical workflow |
| An artifact is excluded as blocked | Keep it out; list it in the report with the reason the build printed |
| Reference "Verified on" date older than 90 days | Warn the operator before relying on it |
| Operator asks to push to a platform | Explain that this toolkit has no push command; follow `references/push-policy.md` |
| Critical findings remain after three rounds | Record anyway; the stage is marked `failed` with the findings; report them |
| Exit code 2 or 3 | Exit 2: report what is missing once, do not retry. Exit 3: correct the command (`--target` is required) |

## Human approval

Release approval (Gate 3) is a precondition, checked by preflight; this skill never
grants it. Ask the operator for the target, and for a custom storefront the hosting
already in use. Show unresolved gaps and excluded artifacts in the report. Any push to a
platform needs its own explicit request in that session and is not done by this toolkit.

## Definition of done

`handoff/<target>/` exists for the requested target; no `[[TO-COMPLETE]]` line remains;
every gap has a workaround or `Status: unresolved`; `validate handoff` reports no critical
finding; the stage is recorded with `--target`; the report names exclusions, unresolved
gaps and that no network call was made. Building again on unchanged inputs changes no
generated file and keeps the completed guides.

## References

- `references/klaviyo.md` — open in step 2 when the target is `klaviyo`.
- `references/shopify.md` — open in step 2 when the target is `shopify`.
- `references/woocommerce.md` — open in step 2 when the target is `woocommerce` (no adapter; generic package).
- `references/custom-storefront.md` — open in step 2 when the target is `custom-storefront` or a headless storefront with a delivery-only provider.
- `references/generic.md` — open in step 2 for `generic` or any target without its own reference.
- `references/runtime-options.md` — open with the custom-storefront reference, when recommending a workflow runtime.
- `references/push-policy.md` — open only when the operator explicitly asks to push to a platform.
