# Future conversation inbox contract

Implementation specification only: no Shopify/WordPress plugin or dashboard is installed. These platforms need separate adapters/authentication; their names do not imply native WhatsApp inbox support.

## Data and history

Use tenant_id + conversation_id on every scoped object. Retain customer/bot/human messages, queries/issues, delivery changes and routing events. A query is a support case with its own intent, status, assignee and resolution; one conversation may have multiple queries.

conversation: contact_id, status (bot_active, waiting_for_human, human_active, resolved, closed), assigned_to, workflow_version, current_node, locale, last_customer_message_at, created_at, updated_at.
message: message_id, provider_message_id, direction, actor (customer/bot/human), body_redacted, content_type, media_reference, occurred_at, received_at, delivery_status, reply_to_message_id.
query: query_id, intent_id, status, assigned_to, resolution, opened_at, resolved_at.
event: event_id, type, actor, occurred_at, payload_redacted. Record transitions, lookup failures, assignments, consent changes and deletions.
Store expiring resource-bound identity grants and communication permission separately. Do not retain credentials/OTPs/secure-link tokens in transcripts.

Admin: filter/search/paginate by contact/date/topic/status/assignee; inspect history/unresolved issues; assign/reassign; reply as a human; add private notes; resolve/reopen; export permitted records; erase/redact under confirmed retention. Keep internal notes out of customer messages.

## Access and privacy

Resolve tenant from trusted installation/authentication context. Shopify sessions and WordPress capabilities must authorize every read/write server-side. Roles: viewer, support agent, supervisor and administrator, with least privilege. Audit privileged actions without retaining erased bodies.

Retention stays needs_confirmation until the client supplies a policy. Do not invent a legal duration or collect real chats in this harness. Implement encryption, restricted media access, signed downloads, redacted logs and backups before live use.

## Event processing

Verify provider webhook signatures. Deduplicate by tenant + provider + event/message identity and event kind; use an idempotent outbox to prevent duplicate sends. Separate occurred_at from received_at. Append statuses and derive them by documented precedence so late delivered events never downgrade read messages; retain failures.

Persist transitions, conversation/query changes and outbox intents atomically. Pin a workflow version per active conversation; define explicit migration/reset behavior. Correlate choices to the sent message and expected node; recover old choices without replaying business operations.

## Handoff and window

Atomically pause the bot on handoff and cancel pending bot outbox items. Keep new inbound messages visible to staff. Resume only on explicit authorized admin action after rechecking service window and identity grants. After-hours copy uses confirmed hours/timezone/queue behavior, without invented SLA.

Check the last customer message immediately before every freeform send. Business messages/status receipts do not reopen the window. Outside it, queue/suppress ordinary messages; independently approved eligible templates require current consent, provider status, locale and purpose checks. Sending a template alone does not authorize freeform follow-ups without a new customer reply.

The authoring template catalogue remains draft. Map provider variables explicitly and validate real payloads later.

## Adapter acceptance

Prove tenant isolation, role access, signed/deduplicated webhooks, transactional outbox, status ordering, redaction, retention/export/erasure, version pinning, scoped identity and actual ownership. Exercise bot/human races, late choices, unavailable APIs, timeouts, expired windows and every intent. These remain open integration work.
