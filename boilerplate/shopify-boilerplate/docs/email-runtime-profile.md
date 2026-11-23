# Email agent → boilerplate runtime profile v1

Use this profile as a requirement in the client's email brief **before** generating the package. The email agent's authoring schema is broader than these application runtimes. Do not delete conditions, downgrade status or remove consent requirements merely to make an existing package import. If client requirements need an unsupported feature, implement and test that adapter first, or select a different execution service.

The agency workflow is: client requirements → agent profile/plan approval → canonical workflow JSON and MJML → compiled HTML/text → audit and release approval → client runtime compatibility check → application installation and live acceptance. No model runs inside the client's application. Different client requirements produce different static packages.

## Accepted package

The canonical directory contains `workflows/*.workflow.json`, `content/<email_id>.en.content.json`, `templates/<email_id>/en/email.html`, and `email.txt`. English only in v1. Shopify's exporter embeds the subject, HTML and text in `agency-email-bundle/v1`; WordPress accepts the same bundle in its dashboard and retains private canonical-directory compatibility. Use `schema: urn:emailkit:workflow`, `schema_version: 1-0-0`, unique canonical IDs and `status: validated` only after validation. Both applications check runtime compatibility; neither can establish author approval from a status string.

Up to 30 workflows, 30 steps per workflow and 100 referenced emails. Each template is at most 500,000 characters/bytes as enforced by its adapter. Keep Shopify bundles below 5 MB. Each workflow is an acyclic, reachable linear chain of `wait`, `send_email`, `exit`, with explicit `start_at`/`next`. Wait durations use days/hours/minutes/seconds, from one second to 30 days. Optional `max_duration` uses the same bounded duration syntax.

## Events, subjects and conditions

Allowed workflow triggers: `customer.login`, `customer.created`, `customer.subscribed`, `cart.abandoned`, `checkout.abandoned`, `order.placed`. See the platform integration README for which are automatically captured and which need a client adapter. The login event was added to the agent catalogue for these integrations; it is a custom application event.

Use `entry.dedupe_key: <trigger-subject>.id`, e.g. `customer.id`, `cart.id`, `checkout.id`, `order.id`. Use `entry.reentry.policy: once_per_subject`; scope is `subject` (or `customer` for customer triggers). Recovery subjects are immutable activity snapshots; a new authenticated activity cancels the old snapshot. They are not platform bearer cart IDs. The runtime derives abandonment after the configured inactivity interval (one hour by default); its entry time is the authenticated source activity. A sequence's additional `wait` steps run after that interval. Explicit `trigger.derivation` is unsupported in v1; document the adapter's configured inactivity derivation in `integration.notes`.

Recovery is always commercial. A recovery entry filter may be exactly `all: [{fact: "cart.line_items_count", op: "gt", value: 0}]`, or the equivalent checkout fact. Other filters and audience segments are unsupported.

Recovery can declare the following canonical conversion exit (additional descriptive `id`, `description`, `outcome` fields are retained):

```json
{
  "id": "order_placed",
  "when": {
    "event_occurred": {
      "event": "order.placed",
      "since": "trigger_time",
      "match": {"customer.id": "$customer.id"}
    }
  },
  "outcome": "converted"
}
```

Declare `customer.id` in the variable registry. Any new order by that customer after the initial activity stops recovery; this is customer-wide cancellation, not attribution to one exact checkout. More specific event matching, historical unsubscribe exits, inventory exits, event branches and wait-for-event steps require an adapter. Suppression/consent are also rechecked at send time.

Allowed guards are an `all` array containing `consent.marketing_email eq true` and/or `recipient.suppressed eq false`. Commercial workflows must include the consent guard. Supported suppression states are `unsubscribed`, `bounced`, `complained`. Business-day calendars, trigger offsets/local times, workflow priorities and mutual exclusion groups are unsupported. There are no send windows or frequency caps in v1. Omit `frequency` or set only `respect_global_cap: false`; there is no implicit global cap. Scope campaign volume in the client's brief.

## Templates and variables

Supported output syntax is `{{ variable }}`, `{{ variable | default: "text" }}`, and `{{ variable | url }}`. Declare every referenced scalar variable in the workflow. Runtime HTML values are escaped; `url` requires HTTPS. No Liquid tags, loops, money/date/truncate filters, nested objects or arrays. If the client needs product tables or other richer dynamic content, implement that rendering/data adapter before generating those templates. Client-authored static HTML layouts are supported.

Built-in current customer/store values: `customer.id`, `customer.email`, `customer.first_name`, `store.name`, `store.url`, `store.postal_address`, `unsubscribe_url`, `preferences_url`. Built-in cart/checkout adapters supply snapshot `id`, `line_items_count`, `recovery_url`, `total_price`, and `currency` under their event scope. The WordPress order adapter supplies `order.id`, `order.number`, `order.status_url`, `order.total_price`, and `order.currency`. Other values need a client adapter; do not require checkout email or product arrays that these adapters do not supply. Missing required values exit the sequence. Optional variables need a fallback when displayed. Commercial HTML must reference postal address, unsubscribe and preference variables, with working client endpoints.

## Error policy

The application enforces three send attempts total, exponential backoff starting at one minute, no send more than six hours late, and no automatic replay of an ambiguous in-flight submission. For canonical `error_handling`, use:

```json
{
  "missing_required_variable": "skip_send_and_exit",
  "send_failure": {
    "retry": {"max_attempts": 3, "backoff": "exponential", "initial": "PT1M"},
    "then": "exit"
  },
  "late_wake": {"max_lateness": "PT6H", "then": "exit"},
  "idempotency_key": "{workflow_id}:{step_id}:{customer.id}"
}
```

Replace the final subject placeholder for cart, checkout or order workflows. Other error policies are rejected. SMTP cannot provide the same provider-level idempotency contract as an HTTP sending API; WordPress holds uncertain sends for operator review. Both adapters require operational monitoring and a reliable scheduler. Native authentication emails and overlapping platform notifications need separate ownership decisions.


## Merchant editing and published runtime extensions

After the initial reviewed authoring handoff, [the client editor](email-editor.md) persists editable drafts and immutable published revisions. The optional workflow `enabled` boolean controls new enrollment. The optional bundle `delivery` object supplies `storeName`, `storeUrl`, `fromName`, `fromAddress`, `replyTo`, `postalAddress`, `preferencesUrl` and integer `inactivitySeconds` (1–2592000). Published editor values feed the actual runtime; provider secrets remain server-only. Existing packages without these extensions keep legacy behavior.

The editor compiles linear commercial workflows with protected consent/suppression/recovery exits. It validates templates and ensures at most 30 days of total waits, without exceeding an imported `max_duration`. Trigger changes require compatible template variables; templates shared across workflows remain shared, so duplicate a template when different scopes need different copy/URLs. Publish pauses sending and invalidates old work; it never establishes email-agent release approval from a status string.
