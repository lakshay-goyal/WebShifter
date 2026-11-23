# WhatsApp runtime authoring profile

Verified against implementation 2026-11-22. Generate a separate client package with `whatsapp_agent`, then convert its canonical directory to a runtime bundle. Client dashboard drafts/published versions become the runtime source of truth; reimporting an older agent package must not silently overwrite client edits.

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
- Lookup/decision boundaries always follow unavailable in this release. Lookup also requires error. No real private order lookup, identity verification, refunds, account changes or arbitrary HTTP actions are implemented.
- Runtime variables have explicit bounds but are never filled with fixture examples or captured customer input. A missing verified value routes to human support. Fact variables read confirmed profile facts.
- Global handlers: menu, human, stop, unknown, timeout, expired, after_hours, unsupported. Exact global aliases are case-insensitive. Ordinary unmatched text recovers; media is represented as unsupported input without downloading attachments.
- Automatic cycles, broken links, unreachable steps and branches without closure/handoff are rejected.
- Templates are retained as draft authoring data. This session chatbot does not submit, approve or send outbound templates. It never follows an expired session with freeform messages.

The legacy deterministic simulator in whatsapp_agent can mock planned lookups. The real adapters intentionally cannot: use unavailable/human branches unless a separately reviewed server integration is implemented. A draft saying provider_status=draft never becomes provider-approved by publishing a chatbot.

## Client editing

The visual editor selects steps, edits localized messages, changes button/list labels and destinations, adds/removes choices and steps, changes entry/global routes and aliases, edits company facts and bounds, checks the draft and previews the conversation. Variable bindings may be removed when their placeholders are removed. Download draft bundle preserves client edits for review/round-trip work.

Saving uses an optimistic draft revision; a stale browser tab cannot replace another saved draft. Publishing creates an immutable version and changes the pointer used by new sessions. Existing active or handed-off sessions retain their pinned version. A resolved thread starts a new session/version on the next inbound message. Server validation repeats all structural checks; the browser is not trusted to certify a workflow.

## Runtime and history

Meta signatures are checked on raw bytes, then the configured account and phone-number IDs are checked. Both phone numbers and BSUID-only customers are supported; outgoing BSUID sends use recipient. Conversations are scoped to platform tenant plus account/phone and customer identity.

Inbound events are durably deduplicated before acknowledgment. Processing records customer messages, queries, transitions and queued responses atomically. Worker operations and owner actions serialize through a non-expiring lock; a crashed worker needs explicit recovery. An active lock must never be cleared without stopping the previous worker and checking uncertain provider sends.

The dispatch boundary rechecks active connection/generation, conversation ownership, latest prompt generation and the 24-hour service window. Human takeover suppresses pending bot replies. STOP suppresses subsequent sends, including human replies; the dashboard cannot silently opt a user back in. A sending timeout/crash is held, without blind retries. Provider acceptance is distinct from delivery; late receipts never downgrade read/delivered states. Unmatched provider receipts are kept separately so they cannot block inbound messages.

Both inboxes paginate conversations/messages, retain support queries, record assignments/resolutions, queue human replies, resume the bot explicitly, export a thread and erase its content. Access is deliberately limited to the store owner (Shopify) or administrators (WordPress); this is not a general staff/agent role-management system.

The chosen retention period is confirmed in setup. Scheduled cleanup processes old conversations in batches, erases dependent message/outbox/query content, and retains only content-free webhook retry identifiers for seven days. Monitor cleanup backlog and include database backups/provider logs in the client's policy. Credentials are encrypted; transcript redaction is best-effort, not a guarantee that all sensitive free text is detected. Do not request passwords/OTPs/payment identifiers.

These inbox identities are not automatically linked to Shopify/WooCommerce customer accounts. Privacy requests for WhatsApp-only contacts require the merchant's inbox export/erasure process. Advanced media viewing, outbound templates, SaaS Embedded Signup, Meta form-based WhatsApp Flows and private commerce capability adapters are outside this session-chatbot release.

## Marketing history update — 2026-11-22

See [marketing history and reporting](marketing-history.md) for engagement events, staff grants, verified customer linking, retention and approved-template campaigns. Earlier local verification records describe their original scope; they do not certify this update or live provider activation.
