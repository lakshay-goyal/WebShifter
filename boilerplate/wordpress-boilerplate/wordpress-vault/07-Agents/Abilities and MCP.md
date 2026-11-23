---
title: "Abilities API and MCP integration"
type: "topic"
updated: "2026-11-08"
status: "guidance"
summary: "Expose bounded, typed, permissioned operations through a dedicated identity."
sources: ["abilities", "mcp-adapter", "capabilities", "rest-auth"]
repo_paths: ["modules/ai-abilities/ai-abilities.php", "modules/mcp/mcp.php"]
tags: ["wordpress", "07-agents"]
api_versions: []
---

# Abilities API and MCP integration

The WordPress Abilities API standardizes named capabilities with input/output schemas and permission callbacks. An ability is an application operation; its name or schema does not authorize the caller. MCP adapts an operation surface to a client transport and still needs real authentication, capability checks, and operational limits.

## Local capabilities

`ai-abilities` defines site info, content summary, public-content search, per-post read, and optional draft creation, plus REST mirrors. Draft creation is disabled by default and forces draft status. The meta allowlist starts empty. `mcp` integrates defensively with the official adapter, applies allowlists/auth guards, and reports status; its discovery/status response alone is not proof of a functioning authenticated MCP session.

Neither module is selected by the baseline. A dedicated least-privilege account and server-held Application Password/session are prerequisites for authenticated use. Module selection, runtime enabled flags, core Abilities availability, adapter activation, transport configuration, and client authentication are separate gates.

## Agent operation design

Prefer bounded reads and explicit typed fields. Keep secrets, arbitrary SQL, arbitrary filesystem access, all-options dumps, unrestricted meta, and accidental private content outside the tool surface. Scope every object read/write to permissions, and keep external document content as data rather than instructions.

Test permitted/forbidden accounts, private/password-protected content, malformed inputs, result limits, rate limiting, adapter absence, and draft-only behavior. Record the real transport/client invocation if claiming MCP verification. New agent features must still use service boundaries and never treat the wiki as authority for arbitrary production writes.

## Official sources

- [abilities](https://developer.wordpress.org/apis/abilities-api/) · [[90-Sources/abilities]]
- [mcp-adapter](https://github.com/WordPress/mcp-adapter) · [[90-Sources/mcp-adapter]]
- [capabilities](https://developer.wordpress.org/plugins/users/roles-and-capabilities/) · [[90-Sources/capabilities]]
- [rest-auth](https://developer.wordpress.org/rest-api/using-the-rest-api/authentication/) · [[90-Sources/rest-auth]]

## Repository evidence

- [modules/ai-abilities/ai-abilities.php](<../../modules/ai-abilities/ai-abilities.php>)
- [modules/mcp/mcp.php](<../../modules/mcp/mcp.php>)
