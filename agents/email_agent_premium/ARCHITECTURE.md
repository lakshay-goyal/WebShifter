# Architecture rules (established before implementation)

This repository is a separate, hosted Python premium service. The existing static
email authoring toolkit remains independent. The November 22 integration extension
adds optional Shopify and WordPress plugin bridges; see `docs/PLUGIN_CONNECTION.md`.

## SOLID rules

1. **Single responsibility:** domain records validate data; sources collect;
   analytics calculate; reasoners interpret; composers draft; delivery providers
   submit; repositories persist; jobs coordinate. None may perform another's I/O.
2. **Open/closed:** extend the registries with new source, analyzer, reasoner,
   composer, and sender classes. Do not add platform branches inside graph nodes.
3. **Liskov substitution:** implementations follow the ports in `ports.py`, return
   the same validated records, and raise explicit errors rather than invent data.
4. **Interface segregation:** collection, analysis, reasoning, composition, sending,
   persistence and report rendering have separate contracts. Read-only collectors
   never receive sending permissions.
5. **Dependency inversion:** application services accept ports in constructors.
   `ApplicationFactory` is the composition root; environment/configuration and
   concrete providers are resolved there, never inside domain calculations.

Business features are cohesive classes, not a collection of global scripts. Small
pure helpers and the CLI entry point are allowed; unnecessary inheritance is not.
Pydantic records are data classes, not service locators.

## Boundaries and execution

`collect -> analyze -> reason (weekly/monthly) -> persist report` is a LangGraph.
Daily calculations work without an LLM. OpenAI receives aggregate data and verified
catalog facts, never customer email addresses or raw dashboard instructions.

Campaign drafting is independent of reporting. A reviewed content + audience hash
is approved explicitly. A worker rechecks consent, suppression, product stock,
frequency, quiet hours, expiration and cancellation immediately before submission.
Dry-run is the default. LLM nodes cannot send, approve themselves, or edit plugins.
Transactional messages remain owned by the client runtime to avoid duplicates.

SQLite provides durable tenant-scoped reports, snapshots, approvals, an outbox,
job deduplication and audit records for a single deployment with a persistent disk.
An external cron invokes bounded jobs; no cron is installed during development.
Provider submission is never equated with delivery or a human read. Uncertain
submissions are held for review, rather than automatically retried.

## Ownership during parallel implementation

- Connectors agent: `connectors/`, connector tests and source-contract documentation.
- Intelligence agent: `analytics/`, analytics tests and analytics-method documentation.
- Content agent: `ai/`, `delivery/`, AI/delivery tests and campaign documentation.
- Main agent: domain contracts, configuration, factories, persistence, graph, jobs,
  CLI/API, scheduling examples, integration tests and final requirements coverage.

The original service implementation stays under this directory. The subsequently
authorized plugin integration owns `email-agent-premium` in each boilerplate and
the narrow hooks documented in its guide. Production stores, provider accounts and
actual recipients are not modified during implementation.

## Adding a feature

Implement the smallest relevant port, write behavior tests, register its builder in
the corresponding factory, and select its name in the tenant configuration. For
additional metrics, implement an analytics component and inject it into the
composite analysis service. See the README for a concrete source extension example.
