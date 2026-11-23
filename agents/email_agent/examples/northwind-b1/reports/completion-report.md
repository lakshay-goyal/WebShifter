# Completion report — Northwind Coffee

| | |
|---|---|
| Store | `northwind-b1` — http://localhost:4173/ (local fixture store B1) |
| Mode | full |
| Package revision | 14 |
| Orchestrator skill version | 1.0.0 |
| Toolkit version | 1.0.0 |
| Gates | profile: approved · plan: approved · release: approved |

Gate approvals in this run were recorded by the lead acting as stand-in operator and reviewer on a synthetic fixture
store. No real business approved anything.

## What was produced

| Artifact | Count | Path |
|---|---|---|
| Business profile | 1 (12 evidenced facts) | `business-profile.json` |
| Site snapshot | 7 pages at two widths, 20 screenshots | `site/` |
| Design tokens and theme | brand tokens, 64 email tokens, theme, preview | `design/` |
| Plan | 3 scenarios included, 27 excluded | `plan/email-plan.json`, `plan/plan-summary.md` |
| Workflows | 3 | `workflows/` |
| Content files | 6 | `content/` |
| Templates (source, HTML, text) | 6 emails, 18 files | `templates/` |
| Previews | 6 emails, 30 screenshots | `previews/` |
| Validation report | 1 | `reports/validation-report.json`, `reports/validation-report.md` |
| Review workbook | 9 sheets plus `_meta` | `reports/northwind-b1-email-automation.xlsx` |
| Review log | 9 approvals, 1 accepted risk | `reports/review-log.json` |
| Handoff packages | klaviyo, shopify | `handoff/klaviyo/`, `handoff/shopify/` |

Emails: `em_order_confirmation_1` (transactional, T1), `em_welcome_series_1`–`3` (commercial, T2),
`em_abandoned_checkout_1`–`2` (commercial, T2). Compiled HTML is 16.5–21.5 KB per email.

## Validation

- Critical: 0 · Warning: 1 · Info: 2 · Deployment-ready: yes
- Blocked artifacts: none. 3 workflows and 6 emails are ready with warnings.
- Checks skipped: none. Link and image checks ran with nothing to check (the templates contain no static URL).
- Open warning: `TOK-07` — in the dark palette the button fill against the dark content surface is 2.84:1 (guide 3:1).
  Accepted as a risk by the stand-in reviewer in the workbook: a lighter fill fails text contrast.
- The review pass found one issue during the run (a sentence in `em_welcome_series_1` that read as a commitment about
  sending frequency). It was fixed through the copywriter and template builder and re-reviewed clean.

## Open confirmations

| Item | Status | What it blocks |
|---|---|---|
| Public HTTPS URL for the logo | missing | Nothing: templates use a text wordmark. Supply the URL to switch to the logo image. |
| 25 email tokens at default or low confidence (dark palette, spacing, muted text) | accepted for this fixture run | Nothing; a real operator should confirm them against `design/token-preview.png` |
| Should a first order end the welcome series early? | open | Nothing; planned without that exit |

## Assumptions used

| Assumption | Where | Basis |
|---|---|---|
| Welcome offsets "+3 days, +4 days" are counted from sign-up (day 3, then day 4) | `wf_welcome_series` | Vendor recommendation [V][KL-10]; the reading is this project's |
| First reminder after 1 hour, second after 1 day | `wf_abandoned_checkout` | Vendor recommendation [V][KL-2] |
| Send window 08:00–21:00 recipient time; 16 hours between marketing emails | commercial workflows | Values of the PRD's illustrative workflow; not confirmed by an operator |
| No offer in any email | all | None was supplied; the site's sale banner is not a recorded fact |
| Scope limited to three scenarios | plan | Stand-in operator's scope for this run |

## Compliance items needing human review

| Workflow | Market | Why |
|---|---|---|
| — | US | None flagged by the recorded rules. Commercial email: opt-out regime, postal address, honest subject [V][LG-1]. |

This package applies recorded rules about consent, footers and classification. It is not legal advice; the business
and its advisers remain responsible for compliance in each market.

## Not done by this system

- No email was sent and no platform was contacted.
- Authentication records (SPF, DKIM, DMARC), unsubscribe headers, suppression handling and consent capture are the
  sending platform's and the integrator's responsibility; see `handoff/<target>/go-live-checklist.md`.
- Rendering in Outlook's Word engine was not reproduced locally; a test send is required before go-live.
- Klaviyo payloads are drafts in the toolkit's own envelope: the request body shape is unverified [U].
- Shopify: three capability gaps are unresolved (items-unavailable exit, unsubscribed exit, `customer.unsubscribed`
  availability); notification types and Liquid variable names are left for the integrator to supply.

## Next steps for the integrator

1. Open `handoff/klaviyo/README.md` (or `handoff/shopify/README.md`) and follow its order of work.
2. Supply the platform names marked "unmapped — integrator to supply" in `variable-mapping.json` and `event-mapping.json`.
3. Build each workflow as a draft from `build-guide.md`; work through `capability-gaps.md`.
4. Complete `go-live-checklist.md`, including test sends to Gmail, Outlook and Apple Mail and the exit-path test.
