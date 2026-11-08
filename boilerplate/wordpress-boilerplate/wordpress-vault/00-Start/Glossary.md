---
title: "WordPress and repository glossary"
type: "reference"
updated: "2026-11-08"
status: "guidance"
summary: "Resolve terms that otherwise mix platform, editor, service, runtime, and integration concepts."
sources: []
repo_paths: []
tags: ["wordpress", "00-start"]
api_versions: []
---

# WordPress and repository glossary

| Term | Meaning here | Read |
|---|---|---|
| Service block/module | Repo unit with module.json/settings/PHP/README | [[09-Playbooks/Change a Service Block]] |
| Gutenberg block | Editor content type with metadata/attributes/rendering | [[04-Blocks/Block Architecture]] |
| Pattern | Reusable arrangement of blocks | [[03-Theme/Patterns and Editor Curation]] |
| Template/part | Query layout/shared structural section | [[03-Theme/Templates Parts and Hierarchy]] |
| MU plugin | Always-loaded plugin path; activation hooks do not run | [[02-Architecture/Runtime and Hooks]] |
| Composition | Resolved per-client selection/settings/dependencies | [[01-Repository/Composition and Settings]] |
| Preset | Named manifest setting overrides | [[01-Repository/Settings Inventory]] |
| Capability | Action/object authorization, not merely a role label | [[02-Architecture/Identity and Permissions]] |
| Nonce | Time-limited CSRF token; not identity or replay-proof transaction ID | [[02-Architecture/Identity and Permissions]] |
| CORS | Browser cross-origin policy; not authentication | [[06-Integrations/Headless Previews and Revalidation]] |
| Transient | Temporary derived state that can disappear early | [[02-Architecture/Caching and Consistency]] |
| Object cache | Cache API; persistence requires backend/drop-in | [[08-Operations/Cache Policy]] |
| WP-Cron | Traffic-triggered scheduled job system | [[08-Operations/Cron Queues and Reliability]] |
| HPOS | Woo order storage backed by supported data stores | [[06-Integrations/WooCommerce and HPOS]] |
| Store API | Customer-facing Woo product/cart/checkout API | [[06-Integrations/Store API and Checkout]] |
| Abilities/MCP | Typed site operations / client protocol adapter | [[07-Agents/Abilities and MCP]] |
| Captured / reviewed / verified | Source retrieval / scoped reading / actual tested behavior | [[00-Start/Coverage and Freshness]] |
| Raw / wiki / schema | Evidence / compiled knowledge / maintenance rules | [[AGENTS]] |

Use [[index]] for the complete catalog and [[00-Start/Task Router]] for task reading sets.
