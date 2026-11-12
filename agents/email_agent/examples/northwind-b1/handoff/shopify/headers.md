<!-- emailkit:generated sha256=b94ea97b215ce71581131342be4601817703ca9fd68e4d255be8bb51a2bf56bd -->
# Headers — shopify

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

## How Shopify sets these headers

- From and Reply-To: the Shopify setting is not recorded — integrator to confirm. The integrator sets From name `Northwind Coffee`, From address `hello@northwind-coffee.test` and Reply-To `support@northwind-coffee.test` for the notification and for the Messaging / Shopify Email automations (manual).
- One-click unsubscribe headers on marketing email (Messaging): yes for marketing email [U] (PRD §11.6). They apply to every commercial email — `em_abandoned_checkout_1`, `em_abandoned_checkout_2`, `em_welcome_series_1`, `em_welcome_series_2`, `em_welcome_series_3`. Whether they are DKIM-covered is not recorded — integrator to confirm; verify both headers on a test send of each commercial email.
- Transactional notification `em_order_confirmation_1`: unsubscribe headers for Shopify notifications are not recorded — integrator to confirm; one-click unsubscribe does not apply (transactional email).
- Integrator must add or confirm: From and Reply-To on every email; `List-Unsubscribe` / `List-Unsubscribe-Post: List-Unsubscribe=One-Click` on the five commercial emails, until a test send shows Shopify adds them.
- Escaping: `variable-mapping.json` sets `escapes_by_default: false`, but the templates escape for themselves — the transpiler adds the `escape` filter to every HTML output (PRD §14.4). `sending_code_must_escape` is empty, so no variable must be escaped by sending code.
