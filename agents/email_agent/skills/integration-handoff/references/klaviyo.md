Read this in step 2 when the handoff target is `klaviyo`, and keep it open while completing the guides.

# Klaviyo

Verified on 2026-11-11 — warn the operator if this is more than 90 days old.

Evidence tags: [V] verified against a cited source, [U] unverified, [A] assumption,
[R] this project's own analysis. Source IDs refer to the PRD's evidence list. Copy the tag
and source ID with every statement you put into a guide.

## Capabilities

| Area | What is recorded | Evidence |
|---|---|---|
| Workflow creation | API: `POST /api/flows` creates a draft (100 per day) | [V][KL-5] |
| Template deployment | API: `POST /api/templates` (HTML) | [V][KL-7] |
| Events | Native Shopify/WooCommerce integrations; `POST /api/events` for custom storefronts | [V][KL-9] |
| Handoff output | Flow definition payloads, template payloads, build sheet as fallback | PRD §21.2 |
| Template syntax | Django-style, e.g. `{{ first_name\|default:'there' }}` | PRD §14.4 |
| Escaping | The Django-style engine escapes by default [V][SEC-2]; whether Klaviyo keeps that default is undocumented [U] | PRD §14.4 |
| Abandoned checkout, delays and conditions, marketing consent state, suppression | Yes (ESP flow engine column) | PRD §11.6 |
| Stop on purchase | Filter or exit condition | PRD §11.6 |
| One-click unsubscribe headers | Yes [U per vendor] | PRD §11.6 |
| Maximum delay | Not recorded — integrator to confirm | — |
| Request body of either endpoint | Not recorded — integrator to confirm | — |

## Vocabulary mapping

| Canonical | Klaviyo | Source |
|---|---|---|
| workflow | flow | PRD §21.2 ("flow definition payloads") |
| `customer.first_name` | `first_name` | PRD §14.4 (the only variable name recorded) |
| event | metric — names not recorded; integrator to supply | adapter; PRD §21.4 ("platform trigger / webhook / metric") |
| Any other variable, trigger, filter or setting name | Not recorded — integrator to confirm | — |

## Known limits

- Flow creation through the API: 100 per day; flows are created as drafts [V][KL-5].
- The vendor advises against pre-creating flows in customer accounts [V][KL-6]; show this to the operator before any push (`push-policy.md`).
- Whether Klaviyo keeps the engine's default escaping is undocumented [U]: an adversarial-data test send is required.
- Maximum delay, metric names and request body shapes: not recorded — integrator to confirm.

## What the package contains for Klaviyo

- `templates/<email_id>/<lang>/email.html` in Django-style tags.
- `payloads/flows/<workflow_id>.json`: `status: "draft"`, `endpoint` (`POST /api/flows`, [V][KL-5]),
  `unresolved`, `not_expressed`, `body`. The `payload_shape` is this toolkit's own envelope
  (`emailkit/klaviyo-flow-draft/1`); the body shape is unverified [U]: `body` is the canonical
  data, not a Klaviyo request. Say so in the README and build guide.
- `payloads/templates/<email_id>.<lang>.json` for `POST /api/templates` [V][KL-7].
- `event-mapping.json`: events reach Klaviyo through the store's commerce-platform integration [V][KL-9];
  each entry carries `origin: "<commerce platform> integration"` where the profile names Shopify or WooCommerce.

## What the adapter leaves unmapped

Metric (event) names; every variable name except `first_name`; the request body of both
endpoints; the maximum delay; the exact filter or exit-condition setting for each exit
condition (gap workaround "filter or exit condition", exact setting not recorded [U]). Each
appears as "unmapped — integrator to supply" or as a gap.

## Build-guide patterns (completing `[[TO-COMPLETE]]`)

- **Build guide, per workflow.** Steps: (1) confirm the trigger metric arrives through the
  store's integration [V][KL-9] — metric name: unmapped, integrator to supply; (2) create the
  flow as a draft, by hand or from `payloads/flows/<workflow_id>.json` after mapping `body` to
  the real request shape [U]; (3) add each wait with the exact duration listed; (4) add each
  exit condition as a flow filter or exit condition (exact setting not recorded [U]); (5) for
  each send, upload the template (`payloads/templates/…` for `POST /api/templates` [V][KL-7]
  or paste `email.html`), set subject and preview text exactly as listed; (6) apply the
  marketing-consent guard for commercial workflows; (7) leave the flow in draft. Mark steps
  1, 3, 4, 6 and 7 manual; 2 and 5 can be automated only by an integrator outside this toolkit.
- **Capability gaps.** Exit conditions: `- Workaround: Express it as a flow filter or exit
  condition (PRD §11.6: "filter or exit condition"); the exact setting is not recorded [U].`
  Waits: no maximum delay is recorded, so do not invent one.
- **Headers.** One-click unsubscribe: Yes [U per vendor] (PRD §11.6). How Klaviyo sets From and
  Reply-To: not recorded — integrator to confirm.
- **README.** Order of work: integration and metrics → templates → flows (draft) → test sends →
  activation by a named person. Automated: nothing in this toolkit; API endpoints exist
  for flows and templates [V][KL-5][KL-7]. Manual: everything else.

## Go-live checklist items

- Adversarial-data test send to confirm escaping (Klaviyo default undocumented [U]).
- Each flow run end-to-end with a test contact, including the exit path (place an order to trigger the exit).
- Guard tested with an unsubscribed test contact.
- Test send per template to Gmail, Outlook and Apple Mail seed addresses.
- Fallbacks verified with a contact that has no first name (`default:'there'`).
- All flows in draft; activated by a named person.
- Vendor guidance against pre-creating flows [V][KL-6] shown before any push.
