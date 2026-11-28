# Execution modes

Read this when the requested mode is unclear or unusual. Source: PRD §17.3.

## The seven modes

| Mode | Stages run | Preconditions | Typical request |
|---|---|---|---|
| `full` | site → discovery → design → plan → workflows → copy → templates → audit → workbook → handoff, with all three gates | Store URL | "Generate the email automation package for …" |
| `workflow-only` | site (facts only) → discovery → plan → workflows → audit (schema and semantic checks) → workbook | Store URL or an existing profile | "Just the sequences and JSON" |
| `design-only` | site → design | Store URL | "Extract the email design tokens" |
| `template-only` | copy (only where content is missing or stale) → templates, for the selected email IDs | Approved plan; email tokens | "Rebuild the templates for …" |
| `validation-only` | audit | Any existing artifacts | "Audit this package" — changes nothing but the report |
| `export-only` | workbook and/or handoff | Canonical data; a current validation report | "Rebuild the workbook" / "Prepare the Klaviyo handoff" |
| `incremental` | Whatever the toolkit reports as not current | An existing manifest | "I changed X — update what's affected" |

## Choosing

1. A new store with a URL and no other instruction → `full`.
2. An existing store and "continue", "resume", "pick up" → `incremental`. Nothing is redone: finished stages are `current`.
3. The operator reports a change ("the returns policy changed", "use a different body font", "make the first delay four hours") → `incremental`.
4. The operator names an output ("only the workbook", "only the tokens") → the narrowest mode that produces it.
5. Still unclear → ask one question offering the two most likely modes.

## Running a mode

    node kit/cli.mjs manifest plan --store <store_id> --mode <mode> [--only <ids>] [--target <target>]

- `--only` takes comma-separated email IDs (`em_…`) or workflow IDs (`wf_…`). It narrows per-email and per-workflow
  artifacts; artifacts that are not per-email are always listed.
- `--target` names the handoff target (`klaviyo`, `shopify`, `custom-storefront`, `generic`). Without it the toolkit
  uses targets recorded earlier, then the profile's platforms, then `generic`.
- In `incremental` mode only stages that have work are printed.

## What the states mean for the model's work

| State | What to do |
|---|---|
| `missing` | The owning stage skill produces it |
| `unrecorded` | The file exists but was never validated and recorded: run the owning skill's validation and record steps |
| `stale_authoring` | An input the model wrote against has changed: the owning skill revises it |
| `stale_mechanical` | Only toolkit-derived inputs changed: the owning skill's mechanical rebuild is enough (no rewriting) |
| `modified` | Someone edited it by hand since it was recorded: ask before overwriting; if it should stand, validate and record it as it is |
| `blocked_on_approval` | A gate must be approved (or re-approved because the approved file changed) first |
| `current` | Nothing |

## Worked examples (PRD §17.4)

| Change | What the plan shows | Model work |
|---|---|---|
| Body font changed in `design/email.tokens.json` | `design` (theme, mechanical), `templates` (`email.html`, mechanical), then audit, workbook, handoff | None for the rebuild; lint may turn a template into an authoring task |
| A wait duration changed in a workflow file | `workflows` (`modified` → validate and record), then audit, workbook, handoff. No content or template is stale. | None |
| A fact changed in the profile | Gate 1 re-opens; content files citing that fact are `stale_authoring`; their templates follow | Rewrite the affected sentences; rebuild those templates |
| A scenario added to the plan | Gate 2 re-opens; only the new workflow, content and template artifacts are `missing` | Only the new items |

## Non-interactive use

`validation-only` and `export-only` need no operator input and are safe to run unattended. Every other mode
contains a gate and is interactive in chat.

**Headless mode (agency harness).** The harness collects each gate approval from a person outside the chat (a
review screen), and signs it into an approvals file with the key in `EMAILKIT_APPROVAL_KEY`:

    node kit/cli.mjs build sign --store <store_id> --gate <profile|plan|release> --approver "<name>" --approvals <file>

`build sign` refuses exactly what `manifest approve` refuses (incomplete stage, open critical findings, open review
items) and binds the approval to the current hash of the gated artifacts. The package is then produced without
chat gates:

    node kit/cli.mjs build --store <store_id> --approvals <file> [--only-passing] [--tenant <id>]

`build` verifies the signature and that no approval is superseded, records the approvals in the manifest
(`by: "<name> (signed approvals file)"`), runs the kit validation and the runtime-profile check, and writes
`export/agency-email-bundle.json` (`agency-email-bundle/v1`, status `validated` only for workflows that pass).
A wrong key, a tampered file or a changed plan refuses the build (exit 1); a missing key is exit 2. The key belongs
to the approval step, never to the agent runner. Interactive runs keep using `manifest approve`.
