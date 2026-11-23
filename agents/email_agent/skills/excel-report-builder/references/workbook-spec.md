Read this when someone asks what a sheet, column, colour or status value means, or when checking a build summary against what the workbook should contain.

# Workbook specification

PRD §19 in full, followed by the differences the builder records ("As built"). Where the
two differ, the as-built list describes what the toolkit actually writes.

## 19.1 Purpose and principles

The workbook lets a reviewer who will never open a JSON file understand, question and approve the system.

- **One-way derivation.** Canonical JSON → `reports/workbook-model.json` (flat rows per sheet, built by the toolkit) → `.xlsx` (written by the workbook script). The model never types a cell.
- **Reproducible.** The same canonical inputs produce the same workbook bytes: fixed sheet order, row order sorted by ID, fixed document properties, fixed zip timestamps.
- **Review comes back as data, not as edits to canonical files.** Reviewers fill in review columns; an import command reads them into `reports/review-log.json`. The orchestrator then turns each requested change into a targeted edit through the normal skills.

## 19.2 Sheets

Nine visible sheets: a cover plus the eight proposed in the brief. A hidden `_meta` sheet stores the package revision and the hash of `workbook-model.json`; it is used by the consistency check and by review import.

**0. Cover** — store name, generated date, package revision, counts (workflows, emails, findings by severity), a legend of status values and colours, how to review, and a disclaimer that compliance items require human review.

**1. Automation Overview** — one row per workflow.

| Column | Source |
|---|---|
| Workflow ID (link to its first row on Sequence Timeline) | `workflow_id` |
| Name | `name` |
| Purpose | `objective` |
| Audience | `audience` summary |
| Legal class | `legal_class` |
| Trigger (plain language) | `trigger.event` via catalogue label |
| Emails | Count of send steps |
| Total duration | Sum of the longest path |
| Stops when | `exit_conditions[].description` joined |
| Consent basis by market | `consent.by_market` |
| Platform support | native / derivable / custom, from the adapter check |
| Readiness | From validation report: Ready / Ready with warnings / Blocked |
| Review status | Dropdown |
| Reviewer notes | Free text |

**2. Sequence Timeline** — one row per step, grouped by workflow, in path order.

| Column | Source |
|---|---|
| Workflow ID | — |
| Order | Path position; branches shown as `3a`, `3b` |
| Step type | wait / send / branch / exit |
| Delay before this step | Human-readable duration ("1 hour", "2 business days") |
| Cumulative time from trigger | Computed |
| Condition (plain language) | Rendered from the condition structure |
| Email ID (link to Email Inventory) | — |
| Subject line | From content |
| Timing basis | "Vendor recommendation (Klaviyo)", "Assumption — confirm", "Set by operator" |

**3. Email Inventory** — one row per email per language.

| Column | Source |
|---|---|
| Email ID | — |
| Workflow | — |
| Purpose | Plan |
| Legal class; Presentation tier; Tier rule applied | Plan |
| Language | — |
| Subject; Preview text | Content |
| Primary call to action | Content |
| Template files (relative hyperlinks to `email.html`, `email.txt`, preview image) | Paths |
| HTML size (KB) | Build output |
| Facts cited | Fact IDs from content claims |
| Validation | Pass / Warnings (n) / Critical (n) |
| Review status; Reviewer notes | Dropdown; free text |

**4. Triggers and Conditions** — one row per trigger, entry filter, guard, exit condition, suppression rule, re-entry policy and frequency cap.

| Column | Source |
|---|---|
| Workflow ID | — |
| Rule type | Trigger / Entry filter / Guard / Exit / Suppression / Re-entry / Frequency / Send window |
| Rule (plain language) | Rendered |
| Rule (canonical) | Compact JSON, for the integrator |
| Events involved | — |
| Evaluated | Once at entry / Before every step / Before every send |

**5. Personalization Variables** — one row per variable per workflow.

| Column | Source |
|---|---|
| Variable; Type; Required; Fallback | Registry |
| Data source | event / customer profile / store / computed |
| Personal data | none / personal / sensitive |
| Used in (email IDs) | Content `variables_used` |
| Target platform name | Adapter `platform_map`, blank until handoff runs |
| Example value | Registry |

**6. Brand Design Tokens** — one row per email token.

| Column | Source |
|---|---|
| Token; Group | Token path |
| Email value | `$value` |
| Swatch | Cell filled with the colour (colour tokens only) |
| Website value | The brand token it derives from |
| Transformation | For example "oklch → hex", "rem → px", "contrast adjusted from 3.9 to 4.6" |
| Contrast ratio | Where applicable |
| Confidence | high / medium / low / default |
| Status | OK / Needs confirmation |

**7. Integration Requirements** — one row per required event, capability and manual task.

| Column | Source |
|---|---|
| Requirement | Event or capability name |
| Needed by (workflows) | — |
| Availability on target | native / derivable / custom |
| Platform source | Catalogue mapping (for example the webhook topic or flow trigger name) |
| Work required | From adapter check |
| Owner; Status | Dropdowns |

**8. Validation Results** — one row per finding.

| Column | Source |
|---|---|
| Finding ID; Check ID | Report |
| Severity | critical / warning / info |
| Area | workflow / content / template / tokens / integration / compliance |
| Artifact (hyperlink) | — |
| What was found; Recommended fix | Report |
| Blocks deployment | Yes / No |
| Resolution status | Dropdown: Open / Fixed / Accepted risk / Not applicable |

## 19.3 Formatting

| Element | Specification |
|---|---|
| Header row | Bold, white text on dark neutral fill, frozen, auto-filter enabled |
| First column | Frozen on wide sheets |
| Column widths | Set per column; long text wrapped, top-aligned |
| Tables | Each sheet's data is a named Excel table |
| Status colours (conditional formatting) | Ready / Pass / Approved: green fill. Warnings / Needs confirmation / Changes requested: amber. Blocked / Critical / Rejected: red. Colour is always paired with the text value. |
| Legal class | Transactional: neutral. Commercial: blue tint. |
| Dropdowns | Data validation lists on review and status columns |
| Links | Internal links between sheets; relative links to files in the package |
| Fonts | One sans-serif family, 10–11 pt; no merged cells in data ranges |
| Print | Landscape, fit to one page wide, header row repeated |
| Protection | Derived columns locked; review columns unlocked; sheet protection without a password (prevents accidents, not tampering) |
| Formulas | None in data cells. Counts on the cover are written as values so that the workbook needs no recalculation. |

## 19.4 Status values

| Field | Values |
|---|---|
| Readiness (derived) | `Ready`, `Ready with warnings`, `Blocked` |
| Review status (reviewer) | `Not reviewed`, `Approved`, `Changes requested`, `Rejected` |
| Finding resolution (reviewer) | `Open`, `Fixed`, `Accepted risk`, `Not applicable` |
| Token status (derived) | `OK`, `Needs confirmation` |
| Integration status (integrator) | `Not started`, `In progress`, `Done`, `Not applicable` |

`Accepted risk` is available for warnings only. A critical finding cannot be accepted in the workbook; it must be fixed or the affected artifact excluded.

## 19.5 Review workflow

1. The orchestrator builds the workbook and points the reviewer to it and to the previews.
2. The reviewer sets review statuses and writes notes.
3. `node kit/cli.mjs workbook import-review <file>` writes `reports/review-log.json`, keyed by workflow or email ID, recording the workbook's package revision so that stale reviews are detected. (As built, the command also takes `--store <store_id>`.)
4. The orchestrator lists requested changes, applies each through the owning skill, and rebuilds what the manifest reports as stale.
5. Gate 3 passes when every workflow and email is `Approved` and no critical finding is open.

## 19.6 Implementation

A single-file script using XlsxWriter, invoked by the toolkit, reads `workbook-model.json` and writes the `.xlsx`. XlsxWriter is actively maintained, has no dependencies, supports data validation and conditional formatting, and writes fixed zip timestamps [V][DT-27]. The script contains layout and formatting only; all content decisions are already made in `workbook-model.json`. See decision D8 in PRD §25 for the alternatives.

## As built

The builder (`kit/lib/workbook-model.mjs`, `kit/workbook/build_workbook.py`) records these
differences from the specification above:

- **Extra identity columns.** Sequence Timeline has a "Step ID" column after "Order", and Personalization Variables starts with a "Workflow ID" column, so that every row has a stable identity for review import and for the row-count check.
- **Template files split into three link columns** on Email Inventory: "Template: HTML", "Template: plain text" and "Template: preview image", each a relative hyperlink.
- **Integration Requirements rows are prefixed** by kind in the Requirement column: "Event:", "Capability:" or "Manual task:".
- **Owner dropdown values** on Integration Requirements: `Not assigned`, `Store operator`, `Developer or integrator`, `Email platform admin`. (The PRD names the dropdown but not its values.)
- **Cover laid out as a three-column table** (Section, Item, Value): counts, the legend of status values and colours, the how-to-review steps and the compliance disclaimer are rows of that table, so the cover has no merged cells.
- **`_meta` holds the SHA-256 of the raw bytes of `workbook-model.json`** (the file as written, not a re-serialisation), together with the package revision; `validate workbook` (WB-06) and review import compare against it.
- **Resolution status narrows per row:** on a critical finding the dropdown omits `Accepted risk`, and review import does not apply a value outside a row's list.
- **Review import compares the returned workbook with the current model**: values in editable columns become review data; edits anywhere else are ignored and listed; a workbook built for an older package revision is imported with a warning.
