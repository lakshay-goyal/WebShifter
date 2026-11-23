---
title: "Verification strategy and evidence levels"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Use structural checks plus the real affected user path and record what remains untested."
sources: ["coding-standards", "wp-cli"]
repo_paths: ["AGENTS.md", "tests/cli/composition.test.mjs", ".agents/checklists/release.md"]
tags: ["wordpress", "08-operations"]
api_versions: []
---

# Verification strategy and evidence levels

## Required repository gates

```sh
bun run blocks:validate
bun run agency lint --all
bun test tests/cli
bun run agency sync
curl -fsS http://localhost:8080/wp-json/agency/v1/health
```

Lint every touched PHP file using PHP 8.3 in Docker when host PHP is absent. The root instructions also provide an all-module PHP lint command. Regenerating the loader is necessary after source/config changes; never patch the generated artifact to make a test pass.

## Match evidence to change

| Change | Additional evidence |
|---|---|
| UI/template/tokens | Editor + frontend browser check/screenshots, responsive and keyboard states |
| REST route | Positive and negative permission/input tests, no forbidden side effect |
| Commerce | Cart → checkout → real test-mode order, failure states, relevant refund/stock checks |
| Forms/mail | JS + no-JS, validation, actual Mailpit/receiver evidence |
| Cron/webhook/CDN | Queue/runner + actual downstream outcome, retry/failure probes |
| Privacy | Export/erase/prune with real representative records and repeats |
| Headless/MCP | Browser/auth/receiver/transport checks on the actual integration |
| Backup | Restore drill into an isolated environment |

This vault addition changes documentation/tooling, not UI, REST permissions, or commerce behavior. Its own validation requires links/frontmatter/source hashes/Canvas/repo audit plus tooling checks. The accompanying [[01-Repository/Verification Record]] distinguishes repeated structural/boot checks from unperformed optional-service tests.

Use [[templates/Verification Record]] for future work. Avoid “all tests passed” when only static lint or a health endpoint ran.

## Official sources

- [coding-standards](https://developer.wordpress.org/coding-standards/wordpress-coding-standards/) · [[90-Sources/coding-standards]]
- [wp-cli](https://developer.wordpress.org/cli/commands/) · [[90-Sources/wp-cli]]

## Repository evidence

- [AGENTS.md](<../../AGENTS.md>)
- [tests/cli/composition.test.mjs](<../../tests/cli/composition.test.mjs>)
- [.agents/checklists/release.md](<../../.agents/checklists/release.md>)
