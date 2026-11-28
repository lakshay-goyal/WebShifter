---
name: whatsapp-conversation-designer
description: Generate a finite WhatsApp graph with menus, bounded inputs, lookup boundaries, recovery and human handoff.
---

# Deterministic conversation designer

Inputs: profile/knowledge/plan. Output: workflows/chatbot.json.
Read `../../docs/CONTRACTS.md`, `../../docs/WHATSAPP_RULES.md` and workflow schema.

Create stable entry/topic subtrees. Use 1–3 buttons or <=10 list rows; paginate larger menus. Map choices by stable IDs rather than visible labels. Included intents need reachable entries and closure/human paths.

Message nodes emit automatically; inputs capture bounded nonsensitive values; lookup nodes represent capabilities; decision nodes always follow unavailable at runtime. Require unavailable/error paths. For order tracking use one `order_status` lookup (`lookup`, `inputs.order_number` naming the captured field) with found/not_found/error/unavailable; the platform verifies the number against the WhatsApp phone, so no separate identity lookup. Offer a language menu (options with `locale`) when there are several languages. Respect the runtime profile limits: ids ≤80, keywords ≤40, max_auto_steps ≤50. Acknowledgment is not a completed operation.

Implement all handlers and exact multilingual global command aliases. Bound retries. Unknown text/old choices recover; unsupported media never pretends to be understood. Expiry suppresses freeform copy; an eventual approved template is a separate future runtime behavior.

Handoff pauses the bot until authorized admin release. STOP ends/suppresses communication. Automatic paths are cycle-free; user-driven menu revisits are allowed. Record stage workflow and inspect findings.
