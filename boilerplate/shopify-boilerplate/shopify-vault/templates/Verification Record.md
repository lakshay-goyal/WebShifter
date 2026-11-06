---
title: "Template — verification record"
type: "template"
updated: "2026-11-06"
status: "guidance"
summary: "Record reproducible local checks and manual outcomes without secrets or invented success."
sources: []
repo_paths: []
tags: ["shopify", "templates"]
api_versions: []
---

# Template — verification record

## Context

- Date / commit / feature:
- Environment and sanitized app/store identity:
- API/extension/SDK versions:
- Authorized scope and test data:

## Automated checks

| Command/check | Result | Evidence/artifact | Remaining concern |
|---|---|---|---|
| Replace with actual command | Not run / pass / fail | Sanitized output reference | Explicit limitation |

## Manual Shopify and device verification

| Flow | Expected | Observed | Resource/placement evidence |
|---|---|---|---|
| Eligible happy path | Define before test | Not run until observed | No token/customer payload |
| Denied/failure path | Define before test | Not run until observed | Relevant error/state |
| Duplicate/recovery/rollback | Define before test | Not run until observed | Actual final state |

## Conclusion and follow-up

State what the evidence proves, what remains unverified, and next owner/action. Keep current findings separate from historical completion records. Do not record a paid order from a cart URL or dismiss callback.

## Related notes

[[08-Operations/Verification Matrix]] · [[09-Playbooks/Launch a Client Store]]
