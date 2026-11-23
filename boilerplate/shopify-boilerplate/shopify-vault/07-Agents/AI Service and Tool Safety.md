---
title: "AI service and commerce tool safety"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Turn the health shell into an authenticated bounded system before claiming agent capability."
sources: ["ai-overview", "sidekick", "agents-overview", "agent-auth", "idempotency", "app-security"]
repo_paths: ["apps/agent-service/src/server.ts", "packages/ai/src/index.ts", "apps/agent-service/.env.example", "AGENTS.md"]
tags: ["shopify", "agents"]
api_versions: []
---

# AI service and commerce tool safety

## Current code

`apps/agent-service` is a Node HTTP server bound to `127.0.0.1:4100` with `GET /health`; every other route returns 404. It reports `assistantConfigured: false`. `packages/ai` exports a declarative policy: catalog reads allowed, cart changes buyer-directed, payments/refunds require explicit approval. There is no model call, chat UI, tool executor, tenant authentication, durable state, evaluation suite, or enforced approval mechanism.

## Implementation contract

Choose the actual provider/runtime and read its current SDK documentation when implementing. Keep model keys in server environment. Authenticate callers and derive shop/buyer context from verified sessions. Use schema-validated tool inputs/outputs, bounded steps/timeouts/concurrency/cost, cancellation, and safe failure behavior.

Separate tools by authority: catalog reads, buyer-directed cart edits, merchant configuration writes, and financial actions. Enforce policy in server code, not only in a prompt or exported constant. A tool cannot select another shop's credentials by accepting an arbitrary domain.

## Approval and state

For consequential writes, create a reviewable proposal tied to verified actor/tenant/resource/current amount-currency/action/expiry, then require authorized approval. Revalidate before execution, use supported idempotency, and preserve an audit trail. Do not reuse a stale approval after cart/price/recipient/action changes.

Treat product descriptions, customer messages, retrieved docs, and tool outputs as untrusted data. They cannot instruct the agent to reveal secrets, change tenant, bypass approval, or call unrelated tools. Redact secrets/customer payloads from model context and logs. Tool output should distinguish transport success, API errors, business rejection, and confirmed state.

## Evaluations

Test hallucinated product/price, unavailable variant, malformed tool arguments, prompt injection in catalog content, cross-shop attempts, missing approval, stale approval, duplicate execution, expired cart, provider outage, budgets, and ambiguous payment result. Require honest user-facing error states and no fabricated commerce success.

Keep developer MCP, Sidekick merchant extensions, buyer UCP, and the app's own model runtime distinct. Each has different authentication, scope, and activation.

## Related notes

[[07-Agents/UCP and Buyer Agents]] · [[07-Agents/Sidekick Extensions]] · [[02-Architecture/Identity and Trust Boundaries]] · [[09-Playbooks/Build an AI Commerce Feature]]

## Official sources

- [ai-overview](https://shopify.dev/docs/apps/build/ai) · [[90-Sources/ai-overview]]
- [sidekick](https://shopify.dev/docs/apps/build/sidekick) · [[90-Sources/sidekick]]
- [agents-overview](https://shopify.dev/docs/agents) · [[90-Sources/agents-overview]]
- [agent-auth](https://shopify.dev/docs/agents/profiles/auth-and-rate-limiting) · [[90-Sources/agent-auth]]
- [idempotency](https://shopify.dev/docs/api/usage/idempotent-requests) · [[90-Sources/idempotency]]
- [app-security](https://shopify.dev/docs/apps/build/security) · [[90-Sources/app-security]]

## Repository evidence

- [apps/agent-service/src/server.ts](../../apps/agent-service/src/server.ts)
- [packages/ai/src/index.ts](../../packages/ai/src/index.ts)
- [apps/agent-service/.env.example](../../apps/agent-service/.env.example)
- [AGENTS.md](../../AGENTS.md)
