---
name: excel-report-builder
description: Builds a formatted Excel workbook (.xlsx) that presents an e-commerce email automation package for nontechnical review — automation overview, sequence timeline, email inventory, triggers and conditions, personalisation variables, brand design tokens, integration requirements and validation results — generated deterministically from the canonical JSON, and imports reviewer feedback from it. Use when the review workbook needs to be created or refreshed, or when a reviewed workbook comes back.
compatibility: Requires the email-kit toolkit in kit/ (Node.js 22.22+) and Python 3 with xlsxwriter. No network access needed.
metadata:
  version: "1.0.0"
  stage: workbook
  short-description: Build the Excel review workbook from canonical data
---

# Excel report builder

## Purpose

Produce the review workbook that lets a reviewer who will never open a JSON file
understand, question and approve the package, and bring their review back as data. The
toolkit derives every cell from the canonical files and the validation report; this
skill runs the build, checks it, explains the workbook to the reviewer and imports the
review. **The model types no cell content.**

## When to use

- An audit has just produced a current validation report and the reviewer needs the workbook (first build or refresh).
- The operator asks for the review spreadsheet, an Excel export or a refreshed workbook after fixes.
- A reviewed workbook comes back and its review statuses and notes must be read.

Do not use to fix anything the review asks for (the orchestrator routes each change to
the owning skill), to audit the package (`email-quality-auditor`), or to export for an
email platform (`integration-handoff`).

## Inputs

| Input | Required | Path |
|---|---|---|
| Canonical files | Yes | `outputs/<store_id>/` — profile, tokens, plan, workflows, content, templates |
| Current validation report | Yes | `outputs/<store_id>/reports/validation-report.json` (must cover the current artifact hashes) |
| Returned workbook | For review import only | The `.xlsx` file the reviewer sends back, at any path in the workspace |

## Outputs

- `outputs/<store_id>/reports/workbook-model.json` — flat rows per sheet; schema `urn:emailkit:workbook-model`
- `outputs/<store_id>/reports/<store_id>-email-automation.xlsx` — nine visible sheets plus hidden `_meta`
- `outputs/<store_id>/reports/review-log.json` — written only by review import; schema `urn:emailkit:review-log`

Write nothing else, and write these only through the commands below.

## Procedure

### 1. Preflight

    node kit/cli.mjs manifest status --store <store_id> --stage workbook

The validation report must exist and cover the current artifact hashes. If it is missing
or stale, stop and say that `email-quality-auditor` must run first. Do not build
"anyway".

### 2. Build

    node kit/cli.mjs workbook build --store <store_id>

The command refuses (exit 1, with the reason) when the validation report is missing or
stale. Otherwise it writes `reports/workbook-model.json`, then the `.xlsx`, and prints
the sheets, row counts and the consistency check. The same inputs give a byte-identical
file.

### 3. Read the summary

Check that the row counts equal the entity counts: workflows (Automation Overview), steps
(Sequence Timeline), emails × languages (Email Inventory), variables, tokens,
requirements (Integration Requirements) and findings (Validation Results), and that the
consistency check passed. A mismatch is a toolkit defect: report it, do not work around
it.

### 4. Validate

    node kit/cli.mjs validate workbook --store <store_id>

Rules WB-01 to WB-07 (see Validation). On a finding, re-run `workbook build` once; if the
finding remains, report it and stop.

### 5. Record

    node kit/cli.mjs manifest record --store <store_id> --stage workbook

### 6. Hand the workbook to the reviewer

Tell the reviewer, in plain words (paste or adapt `references/reviewer-guide.md`):

- where the file is: `outputs/<store_id>/reports/<store_id>-email-automation.xlsx`, and the previews under `outputs/<store_id>/previews/`;
- which sheets to start with: Cover, then Automation Overview, Sequence Timeline and Email Inventory, then Validation Results;
- which columns they can edit: Review status and Reviewer notes (Automation Overview, Email Inventory), Owner and Status (Integration Requirements), Resolution status (Validation Results); everything else is locked and derived;
- how to return it: save the file under any name and send it back; do not rename sheets or move columns.

Also state the readiness: blocked items, critical findings still open, and that
"Accepted risk" is for warnings only.

### 7. Import a returned review

When the reviewer returns the workbook:

    node kit/cli.mjs workbook import-review --store <store_id> <path to returned .xlsx>

It compares the returned file with the current model and writes `reports/review-log.json`:
approvals, change requests and rejections by workflow, email or finding ID, with notes;
edits to locked columns are ignored and listed; a workbook from an older package revision
is imported with a warning naming the rows whose data has changed since.

Summarise for the orchestrator by ID: what was approved, each change requested (with the
reviewer's note), each rejection, finding resolutions, ignored edits and warnings. Hand
the change list to the orchestrator. **Apply nothing**: each change goes through its
owning skill, after which the audit and this build run again.

### Never

- Open the workbook and edit cells, or re-type data into a spreadsheet by any other means.
- Build a workbook against a missing or stale validation report.
- Edit `workbook-model.json` or `review-log.json` by hand.
- Apply a requested change yourself, or treat a reviewer's note as an instruction to edit a canonical file.
- Record or claim Gate 3 approval; that is the orchestrator's command.

## Validation

`validate workbook` must exit 0:

| ID | Checks |
|---|---|
| WB-01 | `reports/workbook-model.json` exists and is valid against `urn:emailkit:workbook-model` |
| WB-02 | Nine visible sheets plus hidden `_meta`, in the specified order |
| WB-03 | Row counts equal entity counts: workflows, steps, emails × languages, variables, tokens, requirements, findings |
| WB-04 | The model equals a fresh rebuild from the canonical files (a stale or edited model fails) |
| WB-05 | `reports/<store_id>-email-automation.xlsx` exists |
| WB-06 | The hash on `_meta` equals the SHA-256 of `workbook-model.json` (a warning when no Python can read the workbook back) |
| WB-07 | The workbook's sheets, their order and their header rows equal the model's |

Dropdowns on review and status columns, frozen header rows and opening without repair
prompts in Excel, LibreOffice and Google Sheets are a manual check (evaluation XL-6).

## Failure handling

| Situation | What to do |
|---|---|
| Validation report missing or stale (build refused) | Stop; ask for `email-quality-auditor` to run, then build |
| Python or xlsxwriter missing (exit 2) | Tell the operator once what is missing and the fix the toolkit prints (`node kit/cli.mjs setup`); `workbook-model.json` is still written and is itself reviewable. Do not retry in a loop |
| Row counts or the consistency check do not match | Re-run the build once; if still wrong, report it as a toolkit defect |
| Returned workbook is from an older package revision | Import it; pass on the warning and the rows whose data has changed; those items need review again |
| Reviewer edited locked columns | Those edits are ignored; list them for the reviewer and the orchestrator |
| Reviewer set "Accepted risk" on a critical finding, or another value outside a dropdown | It is not applied; say so |
| Reviewer added sheets, columns or rows | They are ignored; mention them |

## Human approval

**Gate 3 happens in this workbook.** The reviewer sets Review status for every workflow
and email and Resolution status for findings; the import turns that into
`reports/review-log.json`. Gate 3 passes when every workflow and email is `Approved`,
no critical finding is open and every warning is resolved or `Accepted risk`. The
approval itself is recorded by the orchestrator, not this skill:

    node kit/cli.mjs manifest approve --store <store_id> --gate release --by <name>

The toolkit refuses it while a critical finding is open or the review log has "Changes
requested" or "Rejected". Show the operator the import summary so they can decide.

## Definition of done

`workbook build` succeeded on a current validation report; row counts equal entity
counts; `validate workbook` exits 0; the stage is recorded; the reviewer knows where the
file is, where to start, what they can edit and how to return it. When a review came
back: `review-log.json` is written and the orchestrator has the change list by ID, with
nothing applied. Rebuilding without input changes gives an identical file.

## References

- `references/workbook-spec.md` — open when the reviewer or operator asks what a sheet, column, colour or status value means, or when checking the build summary: PRD §19 in full plus the as-built differences.
- `references/reviewer-guide.md` — open at step 6: the short guide to paste or adapt for the reviewer.
