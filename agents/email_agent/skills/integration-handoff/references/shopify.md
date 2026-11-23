Read this in step 2 when the handoff target is `shopify` (Shopify notifications, Messaging / Shopify Email and Flow), and keep it open while completing the guides.

# Shopify

Verified on 2026-11-11 — warn the operator if this is more than 90 days old.

Evidence tags: [V] verified against a cited source, [U] unverified, [A] assumption,
[R] this project's own analysis. Copy the tag and source ID with every statement you put
into a guide.

## Capabilities

| Area | Transactional: Shopify notifications | Marketing: Shopify Messaging / Flow |
|---|---|---|
| Workflow creation | Fixed set of notification types (the types themselves are not recorded) | Admin only; `.flow` import through the UI; files must not be hand-edited [V][SH-9][SH-10] |
| Template deployment | Admin paste; no API found [U] | Shopify Email editor |
| Events | Native | Native triggers [V][SH-6] |
| Handoff output | Paste-ready Liquid per notification type | Build sheet mapping each workflow to the nearest built-in automation template, with deviations listed |

Shopify native column of PRD §11.6: order and account transactional email — yes; abandoned
checkout sequence — yes (Messaging); delays and conditions — Flow (max 90 days); stop on
purchase — built into recovery automations; marketing consent state — yes; suppression,
bounces, complaints — yes; one-click unsubscribe headers — yes for marketing email [U];
B2B payment reminders — yes (Flow).

Also recorded (PRD §3, as cited by the adapter): Messaging sends only to subscribed
customers, except the abandoned-checkout email, which can be switched to all customers; a
checkout counts as abandoned after ten minutes [V][SH-3][SH-5].

Template syntax: Shopify Liquid, e.g. `{{ customer.first_name | default: "there" | escape }}`.
The transpiler adds `escape` to every HTML output and maps variable paths to Shopify objects
(PRD §14.4).

## Vocabulary mapping

| Canonical | Shopify | Source |
|---|---|---|
| transactional workflow | notification (type not recorded) | PRD §21.2 |
| commercial workflow | Messaging automation / Flow, nearest built-in automation template | PRD §21.2 [V][SH-6] |
| `customer.first_name` | `customer.first_name` | PRD §14.4 (the only Shopify Liquid name recorded) |
| event | native trigger — names from `kit/catalogue/events.json`, shopify column, with its evidence | adapter |
| Any other name or setting | Not recorded — integrator to confirm | — |

## Known limits

- Maximum delay P90D (Flow) [V][SH-8] (PRD §18.4, §11.6; PRD §3 words it "per workflow"). A
  longer wait is reported as gap kind `wait_exceeds_max_delay` and marked unresolved.
- No workflow API; `.flow` files are imported through the UI and must not be hand-edited [V][SH-9][SH-10].
- Notification templates: admin paste only; no API found [U].
- Messaging sends only to subscribed customers (abandoned checkout excepted) [V][SH-3][SH-5].

## What the adapter leaves unmapped

Exit step, send window, frequency cap, entry filter, deduplication key and re-entry have no
recorded Shopify setting ('unknown' / [U]). The notification types are not recorded. Event
names come only from the catalogue. Everything else is "unmapped — integrator to supply".

## Build-guide patterns (completing `[[TO-COMPLETE]]`)

- **Transactional workflow.** Steps: (1) open the matching notification in the Shopify admin
  (type: not recorded — integrator to confirm which one); (2) paste
  `templates/<email_id>/<lang>/email.liquid` and set the subject as listed; (3) send a test.
  All steps manual (admin paste; no API found [U]).
- **Commercial workflow.** Name the nearest built-in automation template the build guide's
  adapter notes give (from the catalogue). Then list every deviation between the canonical
  workflow and that template: each wait (exact duration), each exit condition, entry filter,
  send window, frequency, re-entry. Stop on purchase is built into recovery automations
  (PRD §11.6). Build it in the admin; mark every step manual. Do not hand-edit `.flow` files [V][SH-10].
- **Capability gaps.** Exit conditions: workaround only where recovery automations cover it
  ("built into recovery automations", PRD §11.6); otherwise `- Status: unresolved`. A wait
  beyond P90D: `- Status: unresolved` — the canonical workflow stays unchanged; a split into
  two automations is not documented for Shopify in the PRD — integrator to confirm.
- **Headers.** One-click unsubscribe: yes for marketing email [U]. Transactional notifications:
  not recorded — integrator to confirm. From and Reply-To setting: not recorded — integrator to confirm.
- **Escaping.** Templates escape for themselves (`escape` filter); `sending_code_must_escape`
  in `variable-mapping.json` lists only outputs the filter cannot cover.
- **README.** Order: notifications (paste) → Messaging/Flow automations (admin build) → test
  sends → activation by a named person. Nothing is automated by this toolkit.

## Go-live checklist items

- Each notification previewed and test-sent after paste; each automation run end-to-end with a test contact, including the exit path (placing an order).
- Consent: Messaging sends only to subscribed customers [V][SH-3][SH-5]; confirm the abandoned-checkout setting the operator wants.
- Guard tested with an unsubscribed test contact; suppression confirmed.
- Adversarial-data test send to confirm escaping.
- Fallbacks verified with a contact that has no first name.
- Every wait within P90D [V][SH-8], or the gap is resolved by the integrator.
- Automations left inactive until activated by a named person.
