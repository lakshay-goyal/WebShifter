---
title: "Agent context and durable findings"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Load the smallest useful reading set and file reusable results back into the wiki."
sources: ["developer", "coding-standards"]
repo_paths: ["AGENTS.md", ".agents/instructions", ".agents/workflows"]
tags: ["wordpress", "07-agents"]
api_versions: []
---

# Agent context and durable findings

## Before implementation

Read root/nearest `AGENTS.md`, [[00-Start/Home]], [[00-Start/Task Router]], and the relevant service/topic/playbook. Check version and consistency registers, then inspect actual source. Run `repo-audit` when the code baseline may have changed. Do not load every raw record into every prompt.

## During implementation

State the owning layer, selected composition, affected contracts, and acceptance criteria. Preserve typed settings, optional service guards, secret boundaries, and generated-output rules. A task involving UI and a service needs both browser checks and the service's runtime/security evidence. A documentation recommendation is not an implemented feature.

## After investigation

File reusable comparisons, resolved bugs, API constraints, and cross-service discoveries as a stable note or an update to the owning note. Cite exact official pages and repository paths. Separate observation, recommendation, unknown, and verified behavior. Update incoming links, [[index]], consistency entries, source dossiers, and [[log]]. Use [[templates/Verification Record]] to avoid vague “tested” claims.

## Source conflicts

Current official versioned contracts govern platform APIs; current code governs local implementation; real runtime evidence governs success. Record conflicts with date, affected files, impact, and next verification rather than silently picking the convenient claim. Stale docs can be corrected while preserving old raw evidence.

This protocol follows the same compounding-wiki approach as the Shopify vault and is governed by [[AGENTS]] and [[00-Start/Maintenance]].

## Official sources

- [developer](https://developer.wordpress.org/) · [[90-Sources/developer]]
- [coding-standards](https://developer.wordpress.org/coding-standards/wordpress-coding-standards/) · [[90-Sources/coding-standards]]

## Repository evidence

- [AGENTS.md](<../../AGENTS.md>)
- [.agents/instructions](<../../.agents/instructions>)
- [.agents/workflows](<../../.agents/workflows>)
