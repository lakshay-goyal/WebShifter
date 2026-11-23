---
title: "Sidekick data and action extensions"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Implement read-only sandboxed data tools and real merchant intent destinations with verified authorization."
sources: ["sidekick", "sidekick-data-guide", "sidekick-actions-guide", "app-auth", "session-tokens"]
repo_paths: ["apps/admin/extensions/sidekick-data", "apps/admin/extensions/sidekick-actions", "apps/admin/extensions/sidekick-actions/intent-schema.json"]
tags: ["shopify", "agents"]
api_versions: []
---

# Sidekick data and action extensions

## Local scaffolds

`sidekick-data` declares `admin.app.tools.data`, API `2025-10`, with `tools.json`, instructions, and a JavaScript entry. `sidekick-actions` declares an `admin.app.intent.link` to `/edit/{id}` with a sample email intent schema/tools. A placeholder destination/schema does not implement a useful merchant action.

## Data tools

Current Sidekick data guidance uses Shopify sandboxed client-side tools with managed installation/token exchange authentication. Tools return JSON/resource links and are for retrieving app data; write actions belong in an action extension/intent. An existing arbitrary MCP server cannot be attached directly in place of this contract.

Keep descriptions/instructions/tools concise, truthful, and within current deployment/runtime limits. The captured guide targets sub-second data responses and limits output size; verify the exact current limits before release. Never put credentials into tool schemas/instructions or make an unbounded external/model call inside a data tool.

Use supported Direct API or app-authenticated backend requests. Validate backend tokens/tenant/resource permissions. Surface a safe error for unauthorized/missing data rather than revealing another installation's record.

## Actions and resource links

Resource-link MIME/type must match the intended action contract. The current action guide says URL placeholders require explicit schema parameter mapping; `{id}` is not filled automatically merely because a value exists. Implement the actual route/UI, read and resolve the incoming intent, bind tools as documented, validate payloads, and require merchant approval for sensitive writes.

A focused inline intent-render surface is a separate option with version requirements; do not silently turn the `admin_link` scaffold into another target. Preserve generated identifiers and current app auth.

## Availability and testing

Check Sidekick availability before showing launch entry points. Test the installed app on an eligible real development environment, tool listing/invocation, valid/invalid schemas, missing IDs, unauthorized records, correct resource-link-to-action mapping, destination route, write rejection, and deployment content checks. Do not describe the current sample email tools as actual email-campaign capability.

## Related notes

[[07-Agents/AI Service and Tool Safety]] · [[05-Extensions/Extension Lifecycle]] · [[04-Admin/Metafields and Metaobjects]]

## Official sources

- [sidekick](https://shopify.dev/docs/apps/build/sidekick) · [[90-Sources/sidekick]]
- [sidekick-data-guide](https://shopify.dev/docs/apps/build/sidekick/build-app-data) · [[90-Sources/sidekick-data-guide]]
- [sidekick-actions-guide](https://shopify.dev/docs/apps/build/sidekick/build-app-actions) · [[90-Sources/sidekick-actions-guide]]
- [app-auth](https://shopify.dev/docs/apps/build/authentication-authorization) · [[90-Sources/app-auth]]
- [session-tokens](https://shopify.dev/docs/apps/build/authentication-authorization/session-tokens) · [[90-Sources/session-tokens]]

## Repository evidence

- [apps/admin/extensions/sidekick-data](../../apps/admin/extensions/sidekick-data)
- [apps/admin/extensions/sidekick-actions](../../apps/admin/extensions/sidekick-actions)
- [apps/admin/extensions/sidekick-actions/intent-schema.json](../../apps/admin/extensions/sidekick-actions/intent-schema.json)
