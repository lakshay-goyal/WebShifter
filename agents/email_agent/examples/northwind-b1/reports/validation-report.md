# Validation report — northwind-b1

Package revision 14 · check catalogue 1.0.0 · toolkit 1.0.0

## Summary

- Deployment ready: **yes**
- Findings: 0 critical, 1 warning, 2 info
- Workflows and emails: 9 not blocked, 0 blocked
- Model review pass: complete (6 email(s) recorded)

A critical finding blocks the artifact it is attached to and any workflow containing a blocked email. Warnings do not
block; each must be resolved or accepted by the reviewer before release. A skipped check is not a pass.
Compliance items need human review; this report is not legal advice.

## Readiness

| Workflow | Readiness |
|---|---|
| wf_abandoned_checkout | Ready |
| wf_order_confirmation | Ready |
| wf_welcome_series | Ready |

| Email | Readiness |
|---|---|
| em_abandoned_checkout_1 | Ready |
| em_abandoned_checkout_2 | Ready |
| em_order_confirmation_1 | Ready |
| em_welcome_series_1 | Ready |
| em_welcome_series_2 | Ready |
| em_welcome_series_3 | Ready |

## Critical findings (0)

None.

## Warning findings (1)

- **TOK-07** `design/email.tokens.json` (/color/dark/action/primary/fill) — button boundary: fill against content surface (dark palette): #2563eb against #1f2937 is 2.84:1 (guide 3:1).
  - Fix: Check this combination in the preview; adjust if the element is hard to see.
  - Owner: design-system-extractor · ID `TOK-07:email.tokens.json:272a`

## Info findings (2)

- **TOK-09** `design/email.tokens.json` — 25 token(s) have default or low confidence and need operator confirmation: color.text.muted (default), color.dark.surface.page (default), color.dark.surface.content (default), color.dark.surface.footer (default), color.dark.text.body (default), color.dark.text.heading (default), color.dark.text.muted (default), color.dark.text.footer (default), color.dark.border.default (default), weight.bold (default), radius.image (low), space.xs (default), …
  - Owner: design-system-extractor · ID `TOK-09:email.tokens.json:f1f6`
- **AUD-03** `workflows` (frequency simulation) — Frequency simulation over 3 workflow(s): a customer who triggers every workflow at the same moment could receive up to 3 email(s) in 24 hours, 2 of them commercial — wf_abandoned_checkout (+1 h); wf_order_confirmation (at once); wf_welcome_series (at once). The declared minimum gap between marketing emails (PT16H) implies at most 2 commercial email(s) in 24 hours. Guards, exit conditions, send windows and the platform's own cap are not applied in this estimate.
  - Owner: email-quality-auditor · ID `AUD-03:workflows:8dcb`

## Checks

| Check group | Check IDs | Status | Reason |
|---|---|---|---|
| site | SCHEMA, SITE-* | run |  |
| profile | SCHEMA, PROF-* | run |  |
| tokens | SCHEMA, TOK-* | run |  |
| plan | SCHEMA, PLAN-* | run |  |
| workflows | SCHEMA, WF-*, WFX-* | run |  |
| content | SCHEMA, CNT-*, P-*, SEC-5, SEC-6, SEC-9, SEC-10, X-02, X-03 | run |  |
| templates | H-*, L-*, T-*, I-01…I-05, D-*, A-*, S-01, K-01, K-02, K-04, K-05, P-*, X-*, TPL-*, TIER-* | run |  |
| templates-rendered | L-02, L-07, P-07, P-08, A-03, A-05, A-08, D-04 (headless browser) | run |  |
| completeness | AUD-01 | run |  |
| protected-facts | SEC-5, AUD-02 | run |  |
| secrets | SEC-2 | run |  |
| frequency | AUD-03 | run |  |
| links | K-03 | run |  |
| images | I-06 | run |  |
| review | REV-* | run |  |

## Descriptive indicators

Counts of objective facts (PRD §23.7). They describe the package; no threshold on them decides anything.

- Extraction confidence: 39 of 64 email tokens are at high or medium confidence.
- Evidence: 5 content block(s) cite a recorded fact.

This report covers 30 file(s) by hash. It confers readiness only while those files are unchanged.
