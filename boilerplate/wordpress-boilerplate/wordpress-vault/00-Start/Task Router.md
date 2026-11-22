---
title: "Task router"
type: "hub"
updated: "2026-11-08"
status: "guidance"
summary: "Read a small task-specific set before editing the owning source."
sources: []
repo_paths: []
tags: ["wordpress", "00-start"]
api_versions: []
---

# Task router

Start with root/nearest instructions and current composition/version/gap checks. Each row is a route into relevant context; it is not a command to load the entire vault.

| Intent | Read | Own source |
|---|---|---|
| Page, header/footer, navigation | [[09-Playbooks/Build a WordPress UI]], [[03-Theme/Templates Parts and Hierarchy]] | Theme templates/parts/patterns |
| UI components / design-system primitives | [[05-Services/components]], [[01-Repository/Editor Block Inventory]] | `modules/components` |
| Tokens/brand/styles | [[03-Theme/Tokens and Theme JSON]], [[03-Theme/UI and Design Consistency]] | Canonical token package + reviewed theme apply |
| Editor block | [[09-Playbooks/Build a Gutenberg Block]], [[01-Repository/Editor Block Inventory]] | `modules/blocks` |
| Content model/CPT/meta/search | [[02-Architecture/Content Models and Queries]], [[02-Architecture/Options Metadata and Settings]] | Owning service + search |
| Service settings/dependencies | [[09-Playbooks/Change a Service Block]], [[01-Repository/Settings Inventory]] | Manifest/PHP/README and selected composition |
| REST/auth/public/private data | [[09-Playbooks/Build a REST Route]], [[01-Repository/REST Inventory]] | Owning service route/callback |
| Form/email/lead CRM | [[06-Integrations/Forms Email and CRM]], [[05-Services/forms]], [[05-Services/email]], [[05-Services/crm-webhooks]] | Three service contracts |
| Consent/analytics/privacy | [[06-Integrations/Consent Analytics and Privacy]], [[08-Operations/Privacy and Data Lifecycle]] | Consent/analytics/privacy |
| Images/media | [[03-Theme/Media and Responsive Images]], [[05-Services/media]] | Media policy + theme attachment rendering |
| SEO/redirects/comments/languages | [[03-Theme/Publishing Navigation and SEO]], [[06-Integrations/Localization and Multilingual Content]] | Owning service(s) |
| Cart/checkout/orders | [[09-Playbooks/Change Commerce]], [[06-Integrations/Store API and Checkout]] | Woo service + actual checkout extension |
| Headless/mobile/frontend receiver | [[06-Integrations/Headless Previews and Revalidation]] | Headless service + separate consumer app |
| AI/MCP | [[07-Agents/Abilities and MCP]], [[05-Services/ai-abilities]], [[05-Services/mcp]] | Authenticated bounded operations |
| Speed/cache/queues | [[09-Playbooks/Optimize a Service]], [[08-Operations/Cache Policy]], [[08-Operations/Cron Queues and Reliability]] | Bottleneck's actual owner |
| Deployment/recovery/client handoff | [[09-Playbooks/Deliver a Client]], [[09-Playbooks/Investigate and Recover]] | Infra/runbooks/selected client |
| New research or stale context | [[00-Start/Maintenance]], [[90-Sources/Source Registry]] | Source catalog/dossier/topic/index/log |

Search from the repository root:

```sh
python3 wordpress-vault/tools/wiki.py search "cart fragments"
python3 wordpress-vault/tools/wiki.py search "agency_setting"
```

Search results are compiled context. Read the cited implementation/current official reference before changing an exact contract.

## Repository navigation — 2026-11-22

[[01-Repository/Code Navigation and Naming]] explains the feature folders, current source names and newcomer reading order.

- [[01-Repository/WhatsApp Agent Premium Integration]] — managed Premium dashboard, evidence feed and activation boundaries.

## Premium email management — 2026-11-22

[[01-Repository/Email Agent Premium Bridge]] owns the optional hosted-agent dashboard, authenticated feed, reports, campaigns and experiments.

- [[01-Repository/Pinterest Agent Integrations]] — optional normal/premium plugins, native catalog evidence, exact approvals and Python API activation.
