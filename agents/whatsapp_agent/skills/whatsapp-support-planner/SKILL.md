---
name: whatsapp-support-planner
description: Plan client-specific support intents, knowledge coverage, deterministic outcomes and future WhatsApp integration capabilities.
---

# Support coverage planner

Inputs: current profile/knowledge. Output: support-plan.json.
Read `../../docs/CONTRACTS.md` and `references/scenario-library.md`.

Choose intents from the actual business/application. Each needs included/excluded/blocked status, reason, entry node, knowledge refs, capabilities and observable acceptance criteria. Separate policy answers, private retrieval and transactions.

Cover relevant onboarding/use, account access, status, billing, returns/cancellation, complaints, privacy and human support. Exclude irrelevant topics explicitly. Do not require every category for every company.

Capabilities need IDs, kind, description, availability and identity scope. Platform names do not prove APIs/permissions; new plugin capabilities stay planned. Identity/ownership requires secure-link verification; phone/reference alone is insufficient, except the `order_status` runtime lookup (`runtime_lookup: "order_status"`), whose platform adapter checks the order number against the phone or email on the order and only returns status/fulfillment/tracking.

Plan invalid replies, unknown questions, media, retry exhaustion, lookup failures/unavailable, after-hours, timeout, expiry, opt-out and handoff. Never invent answers or successful transactions.

Write reports/coverage.md mapping requested topics to branches/gaps. Record stage plan.
