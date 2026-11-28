# WhatsApp runtime authoring profile

Verified against implementation 2026-11-22; runtime v2 (`whatsapp/2`) added 2026-11-28. The machine-readable profile is [`contracts/agency/whatsapp/runtime-profile.v2.json`](../contracts/agency/whatsapp/runtime-profile.v2.json); the Shopify engine, the WordPress engine and the agent simulator all pass [`conversation-vectors.json`](../contracts/agency/whatsapp/conversation-vectors.json) (vendored from `agents/contracts/` by `node agents/contracts/sync.mjs`). Generate a separate client package with `whatsapp_agent`, then convert its canonical directory to a runtime bundle. Client dashboard drafts/published versions become the runtime source of truth; reimporting an older agent package must not silently overwrite client edits.

## Shape

```json
{
  "version": "1.0.0",
  "profile": {"name": "Client", "languages": ["en"], "default_language": "en", "facts": []},
  "graph": {"entry": "main", "handlers": {}, "keywords": {}, "nodes": [], "max_auto_steps": 30},
  "messages": [],
  "templates": []
}
```

This skeleton illustrates keys only; a valid bundle requires complete messages, handlers and graph. Use the export command in the platform integration guide. Do not import the agent's handoff/package.json metadata as a runtime bundle.

- Unique lowercase node/message/choice/fact IDs are 1–80 characters; at most 200 nodes and 20 languages.
- Nodes: message, menu, input, lookup, decision, handoff, end. All node message references exist in every locale. Human handoff copy uses literal text or confirmed company facts so unavailable customer/runtime data cannot prevent escalation.
- Menus use 1–3 reply buttons or at most 10 list rows. Labels: 20/24 characters respectively; list opener: 20. Bodies and worst-case variables are bounded.
- Input: reference or short_text, 1–500 characters and 1–5 attempts; invalid/exhausted paths required.
- Decision nodes always follow unavailable. Lookups require unavailable and error; an `order_status` lookup (`"lookup": "order_status"`, `"inputs": {"order_number": "<captured field>", "email": "<optional field>"}`) also requires found and not_found and is answered by the Shopify Admin API adapter (see Runtime v2). No refunds, account changes or arbitrary HTTP actions are implemented.
- Runtime variables have explicit bounds but are never filled with fixture examples or captured customer input. A missing verified value routes to human support. Fact variables read confirmed profile facts.
- Global handlers: menu, human, stop, unknown, timeout, expired, after_hours, unsupported. Keyword commands are menu, human, stop and optional opt_in; aliases are up to 40 characters, case-insensitive and must not overlap. Ordinary unmatched text recovers; media is represented as unsupported input without downloading attachments.
- Automatic cycles, broken links, unreachable steps and branches without closure/handoff are rejected.
- Templates are retained as draft authoring data. This session chatbot does not submit, approve or send outbound templates. It never follows an expired session with freeform messages.

The whatsapp_agent simulator runs this same engine (a byte-identical copy), with mocked `order_status` outcomes. Only `order_status` has a real adapter; any other lookup always follows unavailable/human. A draft saying provider_status=draft never becomes provider-approved by publishing a chatbot.

## Client editing

The visual editor selects steps, edits localized messages, changes button/list labels and destinations, adds/removes choices and steps, changes entry/global routes and aliases, edits company facts and bounds, checks the draft and previews the conversation. Variable bindings may be removed when their placeholders are removed. Download draft bundle preserves client edits for review/round-trip work.

Saving uses an optimistic draft revision; a stale browser tab cannot replace another saved draft. Publishing creates an immutable version and changes the pointer used by new sessions. Existing active or handed-off sessions retain their pinned version. A resolved thread starts a new session/version on the next inbound message. Server validation repeats all structural checks; the browser is not trusted to certify a workflow.

## Runtime and history

Meta signatures are checked on raw bytes, then the configured account and phone-number IDs are checked. Both phone numbers and BSUID-only customers are supported; outgoing BSUID sends use recipient. Conversations are scoped to platform tenant plus account/phone and customer identity.

Inbound events are durably deduplicated before acknowledgment. Processing records customer messages, queries, transitions and queued responses atomically. Worker operations and owner actions serialize through a 120-second lease. A lease that expires (crashed worker or killed request) is taken over automatically after its in-flight sends are marked held for owner review; they are never blindly retried. Callers wait briefly (5 × 100 ms) for a live lease, so customers/redact and webhook verification no longer fail on a stuck lock. Explicit recovery stays available in the dashboard.

The dispatch boundary rechecks active connection/generation, conversation ownership, latest prompt generation and the 24-hour service window. Human takeover suppresses pending bot replies. STOP sends one opt-out confirmation, then suppresses subsequent sends, including human replies. Only the customer can opt back in (START or an opt_in alias); the dashboard cannot. A sending timeout/crash is held, without blind retries. Provider acceptance is distinct from delivery; late receipts never downgrade read/delivered states. Unmatched provider receipts are kept separately so they cannot block inbound messages.

Both inboxes paginate conversations/messages, retain support queries, record assignments/resolutions, queue human replies, resume the bot explicitly, export a thread and erase its content. Access is deliberately limited to the store owner (Shopify) or administrators (WordPress); this is not a general staff/agent role-management system.

The chosen retention period is confirmed in setup. Scheduled cleanup processes old conversations in batches, erases dependent message/outbox/query content, and retains only content-free webhook retry identifiers for seven days. Monitor cleanup backlog and include database backups/provider logs in the client's policy. Credentials are encrypted; transcript redaction is best-effort, not a guarantee that all sensitive free text is detected. Do not request passwords/OTPs/payment identifiers.

These inbox identities are not automatically linked to Shopify/WooCommerce customer accounts. Privacy requests for WhatsApp-only contacts require the merchant's inbox export/erasure process. Advanced media viewing, outbound templates, SaaS Embedded Signup, Meta form-based WhatsApp Flows and private commerce capability adapters are outside this session-chatbot release.

## Marketing history update — 2026-11-22

See [marketing history and reporting](marketing-history.md) for engagement events, staff grants, verified customer linking, retention and approved-template campaigns. Earlier local verification records describe their original scope; they do not certify this update or live provider activation.

## Runtime v2 (whatsapp/2) — 2026-11-28

- **Language.** A menu option with `"locale": "hi"` switches the session (and later sessions) to that translation. Otherwise a supported profile locale is used (exact, then primary subtag), else `default_language`.
- **Business hours.** The owner sets a timezone and weekly same-day ranges in WhatsApp support → Connection & setup → Chatbot hours, opt-out and order lookup (stored per shop as the `runtime-settings` record). A handoff reached while closed routes to `handlers.after_hours`. "Always open" disables the check.
- **Timeout and expiry.** After the idle timeout (default 60 minutes, 0 = off) the worker sweep, or the next inbound, runs `handlers.timeout`; an inbound whose timeout path ends restarts at entry. Past the 24-hour window the session closes at `handlers.expired` and nothing is sent.
- **STOP and START.** STOP sends the stop handler message (or the owner's STOP confirmation text) once, then suppresses. START (owner-configurable aliases) or a bundle `opt_in` alias re-subscribes and starts at entry. Both store consent evidence on the conversation and as a `consent-evidence` record.
- **order_status.** With "Let customers check an order" switched on, the adapter (`whatsapp-order-status-lookup.server.ts`) queries Admin GraphQL `orders(query: "name:\"#<number>\"")` through the offline session and verifies the WhatsApp phone (last 10 digits) against the order, customer, billing and shipping phones, or the captured email against the order/customer email. It follows `found` with `order.number`, `order.status` (financial status, or cancelled), `order.fulfillment_status` and `order.tracking_url` (first HTTPS tracking link, else the order status page), `not_found` without a verified match and `error` on GraphQL/network errors. `unavailable` is used only when the setting is off. The app needs the `read_orders` scope and protected customer data access for order email/phone fields.
- **Runtime variables.** `customer.first_name` (first word of the WhatsApp profile name), `store.name` (settings, else profile name) and the order outputs fill message variables. A missing value still routes to a person.
- **Menus.** Typing an option's label or its number selects it; other text recovers through `handlers.unknown`.
- **Bundles.** An optional `meta` block (`tenant`, `package_revision`, `agent`, `generated_at`, `runtime_profile`) is accepted; imports are always drafts. `agents/contracts/whatsapp/fixtures/northstar-demo.bundle.json` is the agent's reference export.
- **Inline replies.** The webhook processes stored events straight away (after acknowledging Meta); the scheduled worker remains the fallback and also runs the idle/expiry sweep.
