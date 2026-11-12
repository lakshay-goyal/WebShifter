<!-- emailkit:generated sha256=87556b882989d20508fcadfb539bc39e29e24d67517c888db078cd04564169b1 -->
# Headers — klaviyo

- From name: `Northwind Coffee`
- From address: `hello@northwind-coffee.test`
- Reply-To: `support@northwind-coffee.test`
- One-click unsubscribe means a `List-Unsubscribe` header with one HTTPS URI and `List-Unsubscribe-Post: List-Unsubscribe=One-Click`, both covered by the DKIM signature.

## em_abandoned_checkout_1

- Workflow: `wf_abandoned_checkout`
- Legal class: commercial
- One-click unsubscribe headers: apply — commercial email

## em_abandoned_checkout_2

- Workflow: `wf_abandoned_checkout`
- Legal class: commercial
- One-click unsubscribe headers: apply — commercial email

## em_order_confirmation_1

- Workflow: `wf_order_confirmation`
- Legal class: transactional
- One-click unsubscribe headers: do not apply — transactional email; the workflow's consent.unsubscribe is not_required

## em_welcome_series_1

- Workflow: `wf_welcome_series`
- Legal class: commercial
- One-click unsubscribe headers: apply — commercial email

## em_welcome_series_2

- Workflow: `wf_welcome_series`
- Legal class: commercial
- One-click unsubscribe headers: apply — commercial email

## em_welcome_series_3

- Workflow: `wf_welcome_series`
- Legal class: commercial
- One-click unsubscribe headers: apply — commercial email

## How Klaviyo sets these headers

- From and Reply-To: how Klaviyo sets them is not recorded — integrator to confirm. The integrator sets From name `Northwind Coffee`, From address `hello@northwind-coffee.test` and Reply-To `support@northwind-coffee.test` on every flow message (manual).
- One-click unsubscribe headers: Yes [U per vendor] (PRD §11.6). They apply to every commercial email — `em_abandoned_checkout_1`, `em_abandoned_checkout_2`, `em_welcome_series_1`, `em_welcome_series_2`, `em_welcome_series_3`. The setting that enables them, and whether they are DKIM-covered, is not recorded — integrator to confirm; verify both headers on a test send of each commercial email before go-live.
- `em_order_confirmation_1` is transactional: one-click unsubscribe headers do not apply.
- Integrator must add or confirm: From, Reply-To, and `List-Unsubscribe` / `List-Unsubscribe-Post: List-Unsubscribe=One-Click` on the five commercial emails, until a test send shows Klaviyo adds them.
- Escaping: `variable-mapping.json` sets `escapes_by_default: true` and `sending_code_must_escape` is empty, so no variable is listed for the sending code to escape. The Django-style engine escapes by default [V][SEC-2]; whether Klaviyo keeps that default is undocumented [U] — the adversarial-data test send in `go-live-checklist.md` confirms it.
