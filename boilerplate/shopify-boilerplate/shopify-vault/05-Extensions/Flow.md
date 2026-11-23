---
title: "Shopify Flow triggers and actions"
type: "topic"
updated: "2026-11-06"
status: "guidance"
summary: "Implement signed idempotent action endpoints and merchant-enabled workflows."
sources: ["flow", "flow-actions", "flow-triggers", "flow-auth", "events"]
repo_paths: ["apps/admin/extensions/workflow-action/shopify.extension.toml", "apps/admin/extensions/workflow-event/shopify.extension.toml"]
tags: ["shopify", "extensions"]
api_versions: []
---

# Shopify Flow triggers and actions

The repo has `workflow-event` (`flow_trigger`) and `workflow-action` (`flow_action`) TOML scaffolds. The action still points at `https://url.com/api/execute`. No working action endpoint or real trigger invocation is established by those files.

## Eligibility

Flow itself is available to merchants on paid plans, with feature differences by plan. The current guide limits **custom-app Flow extensions** to Plus stores. Do not state that all Flow use universally requires Plus, and do not assume a custom-client extension works merely because Flow is installed.

## Action endpoint

Implement a reachable HTTPS POST endpoint with the current Shopify adapter's `authenticate.flow` or the documented signature verification. This is a separate request contract from normal app loaders and classic webhook handling. Verify tenant/action, validate the property schema, support deployed/older field shapes as required, and deduplicate with the documented `action_run_id` semantics.

The captured guide gives a ten-second action-response window and specific retry/status behavior. Persist durable work and return the correct response for the desired lifecycle; do not apply webhook timing/retry rules by analogy. Handle transient versus permanent failures honestly, with observability and a repeatable operation key.

## Trigger

Define meaningful trigger fields and use the supported Admin trigger invocation contract when the actual event occurs. Payload references must correspond to verified resources. Enable a merchant workflow that starts from the trigger and observe a completed execution. A trigger extension cannot emit events simply because its TOML exists.

## Composition and tests

Use Flow for merchant-configurable orchestration; keep synchronous checkout enforcement in supported Functions. A Flow action can enqueue CRM/ERP work but must not lose it after acknowledging. Test invalid signatures, duplicate action runs, older schema versions, destination outage, retries, cross-shop denial, disabled workflow, and missing scopes.

Complete the configuration, endpoint deployment, merchant workflow activation, and actual run evidence together. Record rollback/disable instructions for the workflow and connector.

## Related notes

[[04-Admin/Events and Webhooks]] · [[09-Playbooks/Integrate an External Service]] · [[05-Extensions/Extension Lifecycle]]

## Official sources

- [flow](https://shopify.dev/docs/apps/build/flow) · [[90-Sources/flow]]
- [flow-actions](https://shopify.dev/docs/apps/build/flow/actions) · [[90-Sources/flow-actions]]
- [flow-triggers](https://shopify.dev/docs/apps/build/flow/triggers) · [[90-Sources/flow-triggers]]
- [flow-auth](https://shopify.dev/docs/apps/build/flow/actions/endpoints) · [[90-Sources/flow-auth]]
- [events](https://shopify.dev/docs/apps/build/events-webhooks) · [[90-Sources/events]]

## Repository evidence

- [apps/admin/extensions/workflow-action/shopify.extension.toml](../../apps/admin/extensions/workflow-action/shopify.extension.toml)
- [apps/admin/extensions/workflow-event/shopify.extension.toml](../../apps/admin/extensions/workflow-event/shopify.extension.toml)
