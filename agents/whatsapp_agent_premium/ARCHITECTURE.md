# Principles established before implementation

This independent Python service operates recurring WhatsApp reviews and approved
premium campaigns. The Python implementation stays in this directory. The separately authorized
boilerplate integrations expose authenticated dashboards and read-only feeds;
production credentials and services are not activated by source changes.

1. **Single responsibility:** data models validate; adapters collect; analyzers
   calculate; AI proposes; policies authorize; providers submit; repositories store;
   application services coordinate. Business classes receive their dependencies.
2. **Open/closed:** named registries construct sources, providers and reasoners.
   Add a class implementing a small port, then register it in the composition root.
3. **Liskov substitution:** all implementations return canonical records, preserve
   tenant scope and report unavailable data/errors explicitly.
4. **Interface segregation:** collection, reasoning, analytics, template lookup,
   submission and persistence use separate contracts. AI has no send credentials.
5. **Dependency inversion:** domain/services depend on Protocols. Factories alone
   resolve configuration, environment secrets and concrete infrastructure.

Use cohesive classes for business capabilities and cross-cutting concerns; small
pure helpers need no artificial class. Keep naming readable for new developers.

Execution route, delivery provider and store platform are separate concepts.
Working route: MANAGED_RUNTIME + META_CLOUD_API. Native/plugin execution fails
explicitly. Shopify is the first native store adapter. WordPress data can enter
through existing normalized exports/HTTPS feeds; the optional Premium plugins now provide a versioned live evidence feed.

LangGraph: collect -> calculate -> review -> publish. Daily metrics do not need
OpenAI. Weekly/monthly AI receives bounded aggregate metrics and verified facts.
Campaigns use independent draft -> immutable approval -> durable outbox -> policy
recheck -> submit -> signed receipt processing. No graph node approves itself.
Unknown submission outcomes are held, never automatically resent.

SQLite is the self-contained development backend. Supabase Postgres uses the same
repository contract and transactional operations through psycopg, with a private
schema and tenant-scoped keys. A persistent deployment and external cron run the
jobs; development does not install schedules or send live messages.

## Navigation and naming rules

Business capabilities have feature folders. HTTP routes, validated models, read-only
sources and database adapters have separate files named for their responsibility.
Use descriptive class names and action-plus-subject method names. Keep public JSON
fields, CLI commands and database record formats stable when renaming Python code.

Start with START_HERE.md; use docs/CODE_MAP.md to locate implementations and
docs/NAMING_CONVENTIONS.md when adding names. Construction remains in
application/application_factory.py; new features implement a small interface and
are injected into application services. See docs/ADDING_A_FEATURE.md.
