---
name: whatsapp-admin-handoff
description: Specify future Shopify or WordPress WhatsApp history and admin inbox behavior, then package static authoring artifacts.
---

# Admin history contract and handoff

Inputs: profile/plan/graph/copy. Output: admin/contract.json.
Read `../../docs/ADMIN_CONTRACT.md` and schema. Write a contract only.

Declare targets from the brief. Include tenant/conversation keys, conversation/message/query/event entities, roles, history events and controls. Add client-specific fields without collecting real history.

Specify secure-link identity scope/expiry. Retention stays needs_confirmation unless sourced/confirmed. Keep privacy/access/export/erasure visible.

List provider setup/approval, tenant auth, verification, signed/deduplicated webhooks, persistence/outbox, dashboard and adapters as gaps. Plain WordPress does not imply WooCommerce; no inbox is implemented here.

Record stage contract. After audited/current stages, export with `node kit/cli.mjs export --client <id> --target <target>`. Draft export needs no approval; it writes the plugin-importable runtime bundle. Never contact platforms, install plugins or record invented review.
