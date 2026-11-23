# Canonical authoring contracts

Version 1.0.0. JSON schemas in `kit/schemas/` are authoritative for structure. The toolkit implements only their documented JSON Schema subset: type, const, enum, properties, required, additionalProperties, items, min/max items, uniqueItems, min/max length, pattern and numeric bounds. Unsupported keywords fail. Semantic validation is in `kit/lib/validate.mjs`.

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
- menu: emit buttons/list copy and wait for a choice ID in options.
- input: emit text, capture a reference or short text, follow next on valid input. Require max_attempts plus invalid/exhausted outcomes.
- lookup: capability boundary. Always include error/unavailable outcomes and unauthorized for private reads.
- decision: wait for a named deterministic outcome. A future adapter computes it; a scenario supplies an outcome event.
- handoff: acknowledge within the service window, transfer to a person and pause the bot.
- end: close the conversation.

Handlers: menu, human, stop, unknown, timeout, expired, after_hours and unsupported. Global commands are explicit case-insensitive exact aliases, without fuzzy matching. Ordinary text outside an input routes to unknown. New topics need graph entries rather than an AI runtime prompt.

Each localized message matches graph choice IDs exactly. Variables use {{name}} with declared bounds, safe examples and a fact/runtime source. Fact examples equal confirmed fact text. Interactive labels are static; paginate large menus through more menu nodes. No executable expressions in copy.

## Capabilities and identity

Capabilities have availability available/planned/unavailable and kind identity_verification/read/request. These are declarations, never integrations. Scope is an exact opaque binding such as order:reference. A real adapter must bind it to tenant, customer, resource, conversation and expiry; matching a literal scope label alone is insufficient.

Verification uses a secure link outside WhatsApp. Never request passwords, OTPs, full card details or government IDs. A phone number/order reference alone does not prove ownership. Private reads require requires_identity, identity_scope and an unauthorized path. Only the verified outcome of an identity_verification capability grants that scope in simulation; real operations must recheck ownership server-side.

Without an explicit mock, a lookup follows unavailable regardless of declared availability. Mocks are node ID -> outcome and never runtime data. Request capabilities describe requests, not completed refunds/cancellations. High-impact actions need later implementation and authorization.

## Simulator semantics

For each locale, start at entry, follow automatic nodes up to max_auto_steps, then consume events: text/choice/outcome/timeout/expired/after_hours/unsupported. Optional event.node tests stale-menu correlation. Invalid choices route to unknown. Retry counts persist per input node for the synthetic session.

After handoff/closure, ordinary events produce no bot replies; stop is honored. Expiry clears identity scopes and suppresses all freeform output, returning suppressed status. No template is automatically sent. Timeout/after-hours do not themselves mean expiry; adapters must check eligibility first.

Copy previews use variable examples, never captured inputs. Customer text is redacted in transcripts. Assertions cover final node/status and optional visited nodes. Every included intent needs a scenario actually entering its subtree. Simulations do not prove real provider behavior.

## Export and review

`review --by` records actual operator design review bound to source and harness hashes. It does not approve a WhatsApp template or make a runtime deployable. `export` reruns validation/simulation, requires current records and writes a new content-addressed directory under handoff/<target>/<digest>. Packages always say contract_only and go_live=false.

Capability gaps, retention unknowns and platform limitations stay visible. There is no send/push/deploy/login command.
