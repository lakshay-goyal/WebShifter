---
title: "WordPress engineering knowledge vault"
type: "hub"
updated: "2026-11-08"
status: "guidance"
summary: "Start with the task, repository boundaries, and the evidence for the selected services."
sources: []
repo_paths: []
tags: ["wordpress", "00-start"]
api_versions: []
---

# WordPress engineering knowledge vault

This is the WordPress counterpart to the sibling Shopify vault: the same persistent-wiki pattern, adapted to the actual service-block boilerplate. Open **wordpress-vault** as an Obsidian vault. No community plugins are needed. The visual overview is `WordPress Service Map.canvas`.

## Start a task

1. Read the repository's root `AGENTS.md` and [[00-Start/Task Router]].
2. Check [[01-Repository/Template Identity]], [[01-Repository/Version Matrix]], [[01-Repository/Capability Matrix]], and [[01-Repository/Consistency Register]].
3. Read only the relevant topic, service, and playbook pages. Inspect the current implementation before editing.
4. Validate the change, file durable findings, append [[log]], and lint the vault.

## Knowledge layers

- **Raw evidence:** immutable web evidence records and repository fingerprints in `raw/`. Records preserve URLs, time, upstream hashes, and short excerpts. They are deliberately not a complete offline mirror of the WordPress handbooks.
- **Compiled wiki:** numbered topic folders explain contracts, local implementation, interactions, activation, failure modes, and verification.
- **Schema:** [[AGENTS]] governs ingestion, query, contradictions, freshness, and maintenance. [[index]] catalogs content; [[log]] records chronology.

## Main routes

| Work | Start here |
|---|---|
| Generate a page or component | [[09-Playbooks/Build a WordPress UI]] |
| Create or change editor blocks | [[09-Playbooks/Build a Gutenberg Block]] |
| Change platform behavior | [[09-Playbooks/Change a Service Block]] |
| Optimize interconnected services | [[02-Architecture/Service Map]], [[08-Operations/Performance Plan]] |
| Work on WooCommerce | [[06-Integrations/WooCommerce and HPOS]], [[09-Playbooks/Change Commerce]] |
| Add APIs, integrations, or AI | [[06-Integrations/REST Contracts]], [[07-Agents/Abilities and MCP]] |
| Ship a client | [[09-Playbooks/Deliver a Client]] |
| Research or refresh context | [[00-Start/Maintenance]], [[90-Sources/Source Registry]] |

The exact coverage and remaining work are in [[00-Start/Coverage and Freshness]]. Captured sources, inspected code, and successful runtime tests are separate evidence levels. This vault does not activate services or prove production readiness.
