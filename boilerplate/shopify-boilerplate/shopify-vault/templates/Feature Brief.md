---
title: "Template — feature brief"
type: "template"
updated: "2026-11-06"
status: "guidance"
summary: "Define a concrete feature with dependencies, activation, checks, and evidence."
sources: []
repo_paths: [".agents/templates/task.md"]
tags: ["shopify", "templates"]
api_versions: []
---

# Template — feature brief

Copy to a suitable implementation/decision note and fill these fields before nontrivial work.

- Business outcome and actor:
- Selected Shopify surface/service and why:
- Current repository entry points:
- Official sources and exact API/target/SDK versions:
- Plan/distribution/access/scopes/protected-data dependencies:
- Data ownership, tenant and buyer boundaries:
- UI states and accessibility:
- Mutation errors, approval, idempotency, failure/retry/reconciliation:
- Server/browser/native/worker/extension boundaries:
- Merchant activation and external configuration:
- Acceptance examples, including denied/failure/duplicate cases:
- Affected type/build/test/schema checks:
- Manual Shopify/browser/native/device evidence:
- Deployment units, operational owner, rollback:
- Remaining gaps and follow-up:

Record implementation status honestly; a plan does not mean the feature works. Use the existing `.agents/templates/task.md` if a code task prefers that project-level format.

## Related notes

[[09-Playbooks/Build a Storefront Component]] · [[09-Playbooks/Build an Admin Feature]] · [[08-Operations/Verification Matrix]]

## Repository evidence

- [.agents/templates/task.md](../../.agents/templates/task.md)
