# Completion report — <store name>

| | |
|---|---|
| Store | `<store_id>` — <website URL> |
| Mode | <mode> |
| Package revision | <from `manifest plan`> |
| Orchestrator skill version | <metadata.version of this skill> |
| Toolkit version | <from the manifest> |
| Gates | profile: <state> · plan: <state> · release: <state> |

## What was produced

| Artifact | Count | Path |
|---|---|---|
| Business profile | 1 | `business-profile.json` |
| Design tokens and theme | <n> | `design/` |
| Workflows | <n> | `workflows/` |
| Content files | <n> | `content/` |
| Templates (HTML, text, source) | <n> | `templates/` |
| Previews | <n> | `previews/` |
| Validation report | 1 | `reports/validation-report.json`, `reports/validation-report.md` |
| Review workbook | 1 | `reports/<store_id>-email-automation.xlsx` |
| Handoff package | <targets> | `handoff/<target>/` |

## Validation

- Critical: <n> · Warning: <n> · Info: <n> · Deployment-ready: <yes/no>
- Blocked artifacts: <list each with its finding IDs and the owning skill, or "none">
- Checks skipped: <list with reasons, or "none"> — a skipped check is not a pass.

## Open confirmations

| Item | Status | What it blocks |
|---|---|---|
| <profile field or fact> | needs confirmation | <emails or workflows affected> |

## Assumptions used

| Assumption | Where | Basis |
|---|---|---|
| <timing or default> | <workflow / token> | <assumption · vendor recommendation with source · default token> |

## Compliance items needing human review

| Workflow | Market | Why |
|---|---|---|
| <workflow_id> | <market> | <reason recorded in the plan> |

This package applies recorded rules about consent, footers and classification. It is not legal advice; the business
and its advisers remain responsible for compliance in each market.

## Not done by this system

- No email was sent and no platform was contacted.
- Authentication records (SPF, DKIM, DMARC), unsubscribe headers, suppression handling and consent capture are the
  sending platform's and the integrator's responsibility; see `handoff/<target>/go-live-checklist.md`.
- Rendering in Outlook's Word engine was not reproduced locally; a test send is required before go-live.

## Next steps for the integrator

1. <first step from `handoff/<target>/README.md`>
2. <…>
