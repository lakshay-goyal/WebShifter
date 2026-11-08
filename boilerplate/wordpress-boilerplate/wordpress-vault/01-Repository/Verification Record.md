---
title: "Vault creation verification record"
type: "repository"
updated: "2026-11-08"
status: "verified-with-scope"
summary: "Record actual checks for this documentation addition and explicitly bound their meaning."
sources: []
repo_paths: ["AGENTS.md", "tests/cli/composition.test.mjs", "agency.config.json"]
tags: ["wordpress", "01-repository"]
api_versions: []
---

# Vault creation verification record

## Scope

This task adds a repository knowledge vault and agent/navigation references. It does not change service PHP, theme UI, commerce policy, or external-service configuration. The source baseline is the repository at creation time; subsequent final tool/link verification is recorded in [[log]].

## Repeated evidence on 2026-11-08

- `bun run blocks:validate`: 26 blocks structurally valid; baseline resolves to 15; entries exist.
- `bun run agency lint --all`: all 26 real blocks passed, including typed setting/preset checks.
- `bun test tests/cli`: 9 tests passed, 29 assertions; no failures.
- `bun run agency sync`: regenerated baseline's 15 module artifacts and loader through the supported command.
- `curl -fsS http://localhost:8080/wp-json/agency/v1/health`: returned `ok: true` in development after sync.
- Local `wp core version`: 7.1.4; local container PHP: 8.3.36.
- Local `wp plugin list --format=json`: generated agency loader and Bedrock autoloader are must-use; WooCommerce/MCP are not installed in this baseline runtime.
- PHP lint of generated baseline modules and original module/theme PHP (including optional modules): all checked files passed using PHP 8.3 in Docker.
- `python3 wordpress-vault/tools/wiki.py lint --strict`: 199 notes, 1,337 resolved note links, 94 source IDs, zero errors/warnings.
- Repository audit: matches the final baseline of 182 source paths. CLI search and Python compilation passed.
- Disposable-copy negative checks detected broken links, altered raw records, missing Canvas targets, omitted index notes, and source drift. Mocked HTTP checked append-only capture and failure recording. See the final log entry for scope.

## Not claimed

No authenticated REST permission matrix, optional headless/MCP transport, external CDN/CRM/provider delivery, new UI screenshot, checkout/payment/refund, privacy deletion, or backup restore was performed by this documentation task. Those remain required when changing or activating those behaviors. Health is boot evidence, not all-service acceptance.

The vault linter checks structure/hashes/references, not factual correctness, current upstream availability, exploit absence, or production service readiness. See [[08-Operations/Verification Strategy]].

## Repository evidence

- [AGENTS.md](<../../AGENTS.md>)
- [tests/cli/composition.test.mjs](<../../tests/cli/composition.test.mjs>)
- [agency.config.json](<../../agency.config.json>)
