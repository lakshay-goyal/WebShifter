# Architecture principles established before implementation

This is an independent Python recurring Pinterest marketing repository. No
runtime dependency on the one-time repository or existing email/WhatsApp agents.
No writes to website boilerplates, plugins or existing services are in scope.

## SOLID and extension rules

Single responsibility: keep each capability in a cohesive, descriptively named
class/module. Separate domain validation, analysis, planning, generation,
approvals, scheduling, persistence and remote transports. Open/closed: register
provider and feature builders in factory registries; new sources or strategies
must not introduce platform branches inside graph nodes. Liskov substitution:
fixture/dry-run and live adapters implement identical typed contracts with honest
outcomes. Interface segregation: small Protocol ports instead of a universal
service interface. Dependency inversion: inject repositories, sources, models,
publishers and clocks; only the composition factory constructs concrete adapters.

Name files, classes and methods for their purpose, e.g.
`pinterest_performance_metrics_calculator.py`, `approved_pin_publishing_service.py`,
`sqlite_publishing_job_repository.py`, `pinterest_growth_application_factory.py`.
Avoid opaque helpers/managers and monolithic service files. Use capability folders,
a navigable repository map and a worked extension example with registration.

## Runtime and correctness

Python 3.11+, Pydantic, real LangGraph StateGraph workflows, OpenRouter through
LangChain with configurable model, validated structured output, bounded prompts,
timeouts and retries. Daily checks stay deterministic; weekly/monthly reasoning
is optional and constrained by budget. Models propose; deterministic classes
authorize, measure and publish. Use offline fixture and dry-run adapters by default.

Persist tenant-scoped drafts, exact per-Pin approvals, due jobs and outcomes in
SQLite behind ports. Approval binds content, image, board, URL, schedule, account,
tenant and mode. Claim due jobs transactionally; check current stock, facts,
approval, expiry and duplicate history before publishing. A timeout or ambiguous
provider response becomes an uncertain hold requiring reconciliation; do not
promise exactly-once delivery from a non-idempotent external API. Expired running
jobs must become uncertain rather than silently resubmitted. Dry run must never
be recorded as real publication or later upgraded to live without new approval.

Preserve unknown coverage, source age, half-open UTC reporting windows, currency,
attribution source/window and deduplicated order identities. Do not add Pinterest
and store-attributed revenue together. Never infer incremental lift or statistical
winners from insufficient observational data. No Pinterest audience exports for
off-platform targeting. Ad changes require separate eligibility, permissions,
approved budget and exact plan review; no autonomous spending authorization.

## Verification

Use temporary databases and fake model/HTTP boundaries. Exercise daily/weekly/
monthly offline runs, metric denominators/deduplication/currency, structured model
grounding, factory extensions, tenant isolation, tampered/stale approvals, stock
changes, queue concurrency, duplicate jobs, uncertain submissions and dry-run/live
separation. No paid model call, publication, cron installation or deployment in
tests. Document external activation and capability boundaries truthfully.

## Explicit follow-up integration scope — 2026-11-22

The owner subsequently authorized normal and premium plugins in both boilerplates. The HTTP adapter and authenticated source ports extend these principles; the original scope exclusions above describe the initial build. Read docs/BOILERPLATE_HTTP_INTEGRATION.md for current integration boundaries.
