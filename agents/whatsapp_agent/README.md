# Zapo — WhatsApp chatbot authoring agent

A skills-based harness, following the structure of the sibling email agent, that turns a company brief and evidenced support material into a complete, reviewable **deterministic chatbot design**. The coding harness writes the plan, branching workflows and message copy. The dependency-free Node toolkit validates and simulates them. No model API key is needed.

The result includes company knowledge, support intent coverage, button/list menus, bounded input collection, identity and lookup boundaries, error recovery, human takeover, translated message sequences, draft outbound templates, a conversation-history/admin contract, synthetic transcripts, and a versioned handoff package.

## Start

Open this directory as the agent workspace.

```bash
node kit/cli.mjs setup
node kit/cli.mjs init my-client
```

Fill `outputs/my-client/brief.md`, then ask:

> Use $whatsapp-automation to generate the complete WhatsApp support chatbot for my-client from its brief, company documents and website. Prepare a draft Shopify admin handoff.

The toolkit does not invent company knowledge or call an LLM. The agent follows the skills to author the JSON files. Missing facts become explicit questions and blocked branches; the rest of the draft can proceed.

```bash
node kit/cli.mjs manifest plan --client my-client
node kit/cli.mjs validate --client my-client
node kit/cli.mjs simulate --client my-client
node kit/cli.mjs export --client my-client --target shopify
```

The stage skills run `manifest record --client my-client --stage <stage>` after each stage. A design review can be recorded with `review --client my-client --by <reviewer>` only after actual operator approval. Draft export does not require approval and always says `go_live=false`.

## Try the fictional example

```bash
node kit/cli.mjs validate --dir examples/northstar-demo
node kit/cli.mjs simulate --dir examples/northstar-demo --json
cd kit && npm test
```

The example is an invented company with invented policies for testing; never reuse its facts for a client. It covers an app login issue, verified order tracking, billing, returns, FAQs, privacy, unknown input, missing integrations and human support.

## Structure

| Path | Purpose |
| --- | --- |
| `skills/` | Orchestrator and six focused stage skills |
| `.agents/skills`, `.claude/skills` | Local discovery links to the same skill source |
| `kit/` | CLI, schemas, graph/copy validators, simulator, stage hashes and tests |
| `outputs/<client_id>/` | Private client artifacts, ignored by Git |
| `examples/northstar-demo/` | Fictional complete authoring package |
| `docs/` | File contracts, current WhatsApp constraints, future admin behavior and starter prompt |
| `evals/cases.json` | Realistic agent-level evaluation tasks |

## What is delivered

Each client has `business-profile.json`, `knowledge-base.json`, `support-plan.json`, `workflows/chatbot.json`, `messages/catalogue.json`, `templates/catalogue.json`, `admin/contract.json`, `tests/scenarios.json` and `manifest.json`. The agent also writes readable coverage and completion reports. Simulations produce synthetic, redacted preview transcripts.

The same canonical files can be handed to a future Shopify, WordPress, WooCommerce or custom integrator. Exports are **internal contract packages**, not provider API payloads or importable plugin files. They contain open integration gaps and the source hashes.

## Boundaries and checks

This phase does not install plugins, create an inbox, store live chats, verify real users, send messages, refund orders or submit templates to Meta. The admin contract defines how a future implementation must retain user queries and messages, assignments, human replies, delivery history and audits with tenant isolation and role access.

The validator checks shapes, references, facts/evidence links, locales, bounded variables, interactive limits, reachability, automatic cycles, exit routes, required failure paths and admin contract fields. The simulator enforces identity scopes, finite retries, bot pause on takeover and session-expiry suppression using explicit mocks. A semantic review by the agent is still needed for factual accuracy, copy quality, policy correctness, sufficient intent coverage and real provider/runtime behavior.

A confirmed fact is required to quote its source excerpt exactly; this proves traceability, not that the source is true. `docs/WHATSAPP_RULES.md` records the Meta sources and verification date. Recheck them before a real integration.

## Development

Node.js 22+ and Python 3 only for regenerating schemas. No npm dependencies.

```bash
cd kit && npm test
```

From the workspace root, `python3 kit/build-schemas.py` regenerates schemas after a shape change. Stage signatures include all upstream authoring files plus toolkit/skill hashes. Changing an upstream artifact or harness code makes dependent records and design review stale. Export refuses stale stages and existing export destinations. No git commit or remote repository is created by this harness.
