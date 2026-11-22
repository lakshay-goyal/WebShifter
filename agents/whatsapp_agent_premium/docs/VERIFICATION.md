# Local verification — 22 November 2026

- 115 pytest tests passed. Coverage includes adapter contracts, pagination,
  tenant/role authorization, signed ingress, STOP, monotonic receipts, early
  reconciliation, approval digests, price changes, cancellation/handoff races,
  expiry, duplicate/crash recovery, concurrency, budget caps, erasure, service
  reply idempotency, experiments, reports and complete FastAPI flows.
- 14/14 critical offline evaluation cases passed with zero critical failures.
  These use independent fixture expectations and synthetic model responses;
  they are not a live OpenAI quality benchmark.
- Ruff lint and formatting checks passed. Python bytecode compilation passed.
- The offline CLI demo generated a weekly report, one recovery brief, synthetic
  approval and dry-run outbox outcome, with no store/OpenAI/Meta calls.
- Both the source distribution and wheel built successfully under var/dist/.
- The deployment shell wrapper passed shell syntax validation.
- The exact eight Shopify GraphQL reads were validated against the official
  2026-10 schema using Shopify AI Toolkit; no live store request was made.
- Supabase transaction-context/TLS contracts were tested with mocks. No remote
  Supabase database was accessed or changed; live role/RLS acceptance remains
  in the operating guide.

The test runtime emits 17 upstream LangSmith deprecation warnings concerning
Python 3.14's asyncio.iscoroutinefunction. They do not fail the tests.

Three implementation sub-agents handled read-only sources/events, intelligence
and evaluations, and messaging policies/providers. The primary agent integrated
the contracts, repository, graph, APIs, approvals, scheduling and privacy flows.

All authored project changes are confined to this folder. No plugin, original
agent, client application, provider account, live recipient or scheduler changed.
PerformanceReview ARCHITECTURE.md and REQUIREMENTS.md for extension rules and scope limits.

## Later navigation refactor

See [NAVIGATION_REFACTOR_VERIFICATION.md](NAVIGATION_REFACTOR_VERIFICATION.md) for
the feature-folder/naming refactor, preserved contracts and package checks.
