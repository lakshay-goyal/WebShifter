# Canonical authoring contracts

Version 2.0.0 (runtime profile `whatsapp/2`). JSON schemas in `kit/schemas/` are authoritative for structure; limits and runtime semantics come from the shared contract `../contracts/whatsapp/runtime-profile.v2.json`, which both plugins implement (ids 1–80 characters, keywords ≤40, max_auto_steps ≤50, ≤200 nodes). The toolkit implements only their documented JSON Schema subset: type, const, enum, properties, required, additionalProperties, items, min/max items, uniqueItems, min/max length, pattern and numeric bounds. Unsupported keywords fail. Semantic validation is in `kit/lib/validate.mjs`.

| Stage | Files | Meaning |
| --- | --- | --- |
| discovery | business-profile.json, knowledge-base.json | Company identity, languages, voice, sourced facts, unknowns, FAQ answers |
| plan | support-plan.json | Included/excluded/blocked intents, acceptance criteria, capability inventory |
| workflow | workflows/chatbot.json | One deterministic graph with topic subtrees, handlers and commands |
| copy | messages/catalogue.json, templates/catalogue.json | Locale-complete session copy and draft template catalogue |
| contract | admin/contract.json | Future dashboard and storage requirements, with explicit gaps |
| scenarios | tests/scenarios.json | Synthetic inputs, lookup mocks and expected outcomes |

Each stage depends on all earlier stage files. `manifest record` validates cumulative artifacts to that stage and requires earlier records to be current. This deliberately uses conservative invalidation rather than per-message rebuilding. Manifest records and design review are toolkit-owned. Reports and handoffs do not invalidate their own source.

Missing facts stay in profile.unknowns with the paths they block. Excluded/blocked intents must explain why. Do not attach unconfirmed articles to a plan; name missing facts in the intent reason instead.

## Graph model

Nodes have stable lowercase IDs. Types:
- message: emit copy and immediately follow next.
- menu: emit buttons/list copy and wait for a choice ID in options. An option may carry `locale` (a language menu): choosing it switches the session translation. Typing a visible label or its number also selects an option.
- input: emit text, capture a reference or short text, follow next on valid input. Require max_attempts plus invalid/exhausted outcomes.
- lookup: capability boundary. Always include error/unavailable outcomes. `"lookup": "order_status"` with `"inputs": {"order_number": "<captured field>", "email": "<optional captured field>"}` is the one lookup with real plugin adapters (Shopify Admin API, WooCommerce); it needs found/not_found/error/unavailable and nothing else, and its capability declares `runtime_lookup: "order_status"` with `requires_identity: false` because the adapter verifies the order number against the WhatsApp phone or captured email. Any other lookup always follows unavailable in the plugins.
- decision: always follows `unavailable` in the runtime; `unavailable` is required.
- handoff: acknowledge within the service window, transfer to a person and pause the bot.
- end: close the conversation.

Handlers: menu, human, stop, unknown, timeout, expired, after_hours and unsupported. Global commands (menu, human, stop, optional opt_in) are explicit case-insensitive exact aliases, without fuzzy matching. STOP sends the stop node message once as the opt-out confirmation; START (client setting) or an opt_in alias re-subscribes. after_hours is reached when a handoff happens outside the client's business hours; timeout after client-set inactivity; expired when the 24-hour window lapses (nothing is sent). Ordinary text outside an input routes to unknown. New topics need graph entries rather than an AI runtime prompt.

Each localized message matches graph choice IDs exactly. Variables use {{name}} with declared bounds, safe examples and a fact/runtime source. Runtime keys are limited to customer.first_name, store.name, order.number, order.status, order.fulfillment_status and order.tracking_url; a missing value sends the customer to the human handler, so only use them where they are known. Handoff copy may use facts only. Fact examples equal confirmed fact text. Interactive labels are static; paginate large menus through more menu nodes. No executable expressions in copy.

## Capabilities and identity

Capabilities have availability available/planned/unavailable and kind identity_verification/read/request. These are declarations, never integrations. Scope is an exact opaque binding such as order:reference. A real adapter must bind it to tenant, customer, resource, conversation and expiry; matching a literal scope label alone is insufficient.

Verification uses a secure link outside WhatsApp. Never request passwords, OTPs, full card details or government IDs. A phone number/order reference alone does not prove ownership. Private reads require requires_identity, identity_scope and an unauthorized path. Only the verified outcome of an identity_verification capability grants that scope in simulation; real operations must recheck ownership server-side.

Without an explicit mock, a lookup follows unavailable regardless of declared availability. Mocks are node ID -> found/not_found/error/unavailable and never runtime data; only order_status lookups accept anything but unavailable. Request capabilities describe requests, not completed refunds/cancellations. High-impact actions need later implementation and authorization.

## Simulator semantics

The simulator runs the reference runtime engine (`kit/lib/runtime-engine.mjs`, byte-identical to the Shopify engine; the PHP engine passes the same `conversation-vectors.json`). For each locale (as the profile locale), a synthetic greeting opens the session at entry, then events are consumed: text/choice/unsupported, after_hours (closed hours plus the human keyword), timeout (inactivity sweep) and expired (24-hour sweep). Optional event.node tests stale-menu correlation. Invalid choices route to unknown. Retry counts persist per input node. Optional case `settings` and `context` (customer_first_name, locale) feed the runtime.

After handoff/closure, ordinary events produce no bot replies; stop is honored with one confirmation (status suppressed). Expiry closes the session at expired without output; a later customer message starts a new session. No template is automatically sent.

Copy previews use variable examples, never captured inputs. Customer text is redacted in transcripts. Assertions cover final node/status and optional visited nodes. Every included intent needs a scenario actually entering its subtree. Simulations do not prove real provider behavior.

## Export and review

`review --by` records actual operator design review bound to source and harness hashes. It does not approve a WhatsApp template or make a runtime deployable. `export` reruns validation/simulation, requires current records and writes a new content-addressed directory under handoff/<target>/<digest> with `whatsapp-runtime-bundle.json`: exactly what both plugins import (identical to their own exporters) plus `meta` {tenant, package_revision (sha256 of the canonical bundle without meta), agent, generated_at, runtime_profile}. Imports always land as client drafts; packages say go_live=false.

Headless runs (agency harness): `approve --client <id> --by <name>` signs the current package digest with `WHATSAPP_AGENT_APPROVAL_KEY` (the harness holds the key, not the agent runner); `build --client <id> --approvals <file> [--out <bundle.json>]` validates, simulates, records every stage, verifies the signed approval and writes the bundle plus build-report.json with status validated. An edited package supersedes the approval.

Knowledge articles and the support plan stay authoring data: their answers are compiled into messages and confirmed facts, and the deterministic runtime never routes by intent. Shipping them would duplicate copy the client edits elsewhere; wave B may add node intent tags for telemetry.

Capability gaps, retention unknowns and platform limitations stay visible. There is no send/push/deploy/login command.
