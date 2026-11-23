---
title: "Template — topic note"
type: "template"
updated: "2026-11-06"
status: "guidance"
summary: "Copy this schema for a new synthesized capability or concept."
sources: []
repo_paths: []
tags: ["shopify", "templates"]
api_versions: []
---

# Template — topic note

Copy this file to the owning topic folder, replace its frontmatter, set `type: "topic"`, add real source IDs and existing repo paths, and replace all prompts below. Do not mark reviewed/implemented without evidence.

## Purpose and selection

What does the capability do? Which actor/surface/runtime owns it? When should it be selected?

## Platform contract

Exact API/target version; input/output and authentication; scopes; plan/distribution/access constraints. Link relevant official sources and source dossiers.

## Current repository state

Entry points, existing helpers, actual implemented/scaffold/absent status, and dependencies. Separate observation from recommended changes.

## Composition and correctness

Data ownership, tenant/buyer isolation, market/cache behavior, related services, mutation errors, approval/idempotency, failure policy.

## Activation and verification

Required merchant/store/device steps, affected commands, meaningful test cases, manual evidence, rollback, unresolved questions.

Update index, related notes, consistency register if needed, and append log. Run strict lint.

## Related notes

[[00-Start/Maintenance]] · [[AGENTS]]
