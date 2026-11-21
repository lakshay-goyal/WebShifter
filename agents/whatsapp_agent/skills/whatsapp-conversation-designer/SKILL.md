---
name: whatsapp-conversation-designer
description: Generate a finite WhatsApp graph with menus, bounded inputs, lookup boundaries, recovery and human handoff.
---

# Deterministic conversation designer

Inputs: profile/knowledge/plan. Output: workflows/chatbot.json.
Read `../../docs/CONTRACTS.md`, `../../docs/WHATSAPP_RULES.md` and workflow schema.

Create stable entry/topic subtrees. Use 1–3 buttons or <=10 list rows; paginate larger menus. Map choices by stable IDs rather than visible labels. Included intents need reachable entries and closure/human paths.

Message nodes emit automatically; inputs capture bounded nonsensitive values; lookup nodes represent capabilities; decisions use explicit deterministic outcomes. Require unavailable/error paths and identity before private lookup. Acknowledgment is not a completed operation.

Implement all handlers and exact multilingual global command aliases. Bound retries. Unknown text/old choices recover; unsupported media never pretends to be understood. Expiry suppresses freeform copy; an eventual approved template is a separate future runtime behavior.

Handoff pauses the bot until authorized admin release. STOP ends/suppresses communication. Automatic paths are cycle-free; user-driven menu revisits are allowed. Record stage workflow and inspect findings.
