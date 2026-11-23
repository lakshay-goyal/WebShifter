# Approval gates

Read this before presenting any gate. At a gate: show what is listed, in the order listed, and nothing else; ask the
closing question; wait. Record an approval only after the operator gives it in this session.

A gate can be approved only when its stage is complete. If the approved file changes later, the toolkit reports the
approval as `superseded`: present the gate again, saying what changed since the last approval.

## Gate 1 — Profile approval

Stage: discovery. Source: `outputs/<store_id>/business-profile.json`.

Show:

1. One sentence: the business name, model (B2C, B2B or both), commerce platform and email platform.
2. Markets, languages, consent model.
3. Sender identity: from name, from address, reply-to, postal address.
4. A table of facts: ID | category | value | status | evidence (URL or "brief").
5. "Needs confirmation": every value with status `needs_confirmation`, each with what it blocks
   (for example: "postal address — required in every commercial email").
6. "Differences between the brief and the site", if any were recorded.

Then ask: "Approve this profile, or tell me what to correct."

Record:

    node kit/cli.mjs manifest approve --store <store_id> --gate profile --by <name>

## Gate 2 — Plan approval

Stage: plan. Source: `outputs/<store_id>/plan/email-plan.json` and `plan/plan-summary.md`.

Show, in this order, and nothing else:

1. One sentence: how many workflows and emails are proposed.
2. A table: scenario | included/excluded/blocked | reason (≤ 12 words).
3. A table: email ID | purpose | legal class | tier.
4. "Assumed timings to confirm": each timing whose basis is an assumption.
5. "Needs legal review": each workflow and market flagged `review_required`.
6. "Needed from you": offers, programme rules or data the plan depends on.

Then ask: "Approve this plan, or tell me what to change."
Do not start workflow generation until the operator approves.

Record:

    node kit/cli.mjs manifest approve --store <store_id> --gate plan --by <name>

When the operator confirms an assumed timing, the planner records it as confirmed before the gate is approved.

## Gate 3 — Release approval

Stage: workbook. Sources: `reports/validation-report.json`, `reports/<store_id>-email-automation.xlsx`, `previews/`.

Show:

1. Validation totals: critical, warning, info; whether the package is deployment-ready.
2. Blocked artifacts, each with its critical findings and the skill that owns the fix.
3. Checks that were skipped and why (a skipped check is not a pass).
4. Where the workbook is, which sheets to start with, which columns the reviewer may edit, and how to return it.
5. Where the previews are.
6. Compliance items flagged for human legal review. State that this output is not legal advice.

Then ask: "Review the workbook and previews. Approve the release, or return the workbook with your changes."

Record — only when every workflow and email is approved, every warning is resolved or accepted by the reviewer, and no
critical finding is open:

    node kit/cli.mjs manifest approve --store <store_id> --gate release --by <name>

The toolkit refuses this approval while the validation report has an open critical finding or the imported review log
has an item marked "Changes requested" or "Rejected".

## When the operator asks for changes

1. Write down each requested change in one line.
2. Route each to the skill that owns the artifact (profile → business-discovery; scenarios, classes, tiers → email-strategy-planner;
   timing or conditions → email-workflow-generator; wording → email-copywriter; layout → email-template-builder; tokens → design-system-extractor).
3. Re-run `manifest plan` and continue from what it lists.

Suggest a version-control commit after each gate. Do not commit unless asked.
