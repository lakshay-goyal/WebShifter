---
title: "Change a service block"
type: "playbook"
updated: "2026-11-08"
status: "guidance"
summary: "Implement platform behavior through the typed module contract and selected composition."
sources: ["mu-plugins", "hooks"]
repo_paths: ["docs/architecture/module-contract.md", "bin/agency.mjs", ".agents/workflows/feature.md"]
tags: ["wordpress", "09-playbooks"]
api_versions: []
---

# Change a service block

1. Read root `AGENTS.md`, module contract, owning manifest/README/PHP, [[01-Repository/Composition and Settings]], and relevant service/topic notes.
2. Define trigger, data owner, permissions, settings, dependencies, events/caches, failure behavior and acceptance tests. Check whether an existing block owns the setting.
3. Implement in `modules/<id>/`; add a typed setting with a real reader and README entry. Use environment-aware reads for secrets and optional-plugin guards.
4. Register behavior on the correct lifecycle hook. Do not rely on activation hooks, perform slow remote calls on a page request, or put durable logic in the theme.
5. Update a client composition only for an actual requirement. Inspect `bun run agency plan --config <file>` and dependency changes.
6. Run block/all lint, composition validation, affected tests/PHP syntax, `sync`, and health. Add positive/negative permissions for routes, browser checks for UI, checkout for commerce, queue/receiver tests for async work.
7. Update service/reference/consistency/source notes, index and log. Capture fresh repository evidence after the final code change; lint/audit.

For a new block, use `bun run agency new-module <id>` and follow the contract. A larger catalogue is allowed; unrelated clients need not select it.

## Official sources

- [mu-plugins](https://developer.wordpress.org/advanced-administration/plugins/mu-plugins/) · [[90-Sources/mu-plugins]]
- [hooks](https://developer.wordpress.org/plugins/hooks/) · [[90-Sources/hooks]]

## Repository evidence

- [docs/architecture/module-contract.md](<../../docs/architecture/module-contract.md>)
- [bin/agency.mjs](<../../bin/agency.mjs>)
- [.agents/workflows/feature.md](<../../.agents/workflows/feature.md>)
