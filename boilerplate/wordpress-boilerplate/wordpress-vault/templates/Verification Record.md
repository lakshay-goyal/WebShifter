---
title: "Verification record template"
type: "template"
updated: "2026-11-08"
status: "guidance"
summary: "Distinguish an executed check from a planned check and bound every success claim."
sources: []
repo_paths: []
tags: ["wordpress", "templates"]
api_versions: []
---

# Verification record template

## Scope and environment

Date/timezone, commit/release, composition, core/PHP/plugin versions, service/provider/checkout/storage mode, local/staging/production.

## Executed checks

| Check | Command or user path | Expected | Actual | Evidence |
|---|---|---|---|---|
| Replace with real execution | Exact invocation | Concrete outcome | Observed result | Sanitized record/URL/screenshot |

## Negative and failure cases

Underprivileged/anonymous/wrong-object/malformed-token tests, unchanged forbidden side effects, cache/session isolation, provider timeout/retry/duplicate behavior.

## Not performed and limitations

Explicitly list untested optional services, manual checks, transport/provider activation, checkout/refund/restore limitations. Do not copy expected results into actual results.

## Follow-up

Resolved/open consistency entries, rollout/rollback evidence, related sources and owning notes. Update [[log]] and [[index]]. Use repository or decision type and verified-with-scope status only after executing checks.
