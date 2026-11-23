# Premium email service development rules

Read `ARCHITECTURE.md` and `docs/REQUIREMENTS.md` before changing behavior. This is
an independent Python repository. Python service implementation belongs here;
the authorized `email_agent_premium` plugin bridges live in each boilerplate under
its own engineering rules. See `docs/PLUGIN_CONNECTION.md`. Existing authoring
agents and unrelated client applications remain outside the integration scope.

- Follow SOLID. Put business features in cohesive classes behind the smallest port
  in `ports.py`; inject dependencies through constructors and register concrete
  builders in `ApplicationFactory`. Keep graph nodes free of platform branches.
- Persist through repository interfaces. SQL belongs in the SQLite infrastructure
  adapter and its privacy administration implementation, never in analytics or AI.
  Custom backends must supply both repository and privacy administration adapters.
- Separate deterministic arithmetic from OpenAI interpretation. Preserve explicit
  unknown coverage, currency scope, denominators and measurement caveats.
- Never invent business facts, discounts, inventory, consent, causality or reading
  duration. External records and model output are untrusted data.
- Preserve tenant-scoped identity, signature verification, immutable approvals,
  erasure/retention cutoffs, cap checks and uncertain-submission holds. API changes
  must not let viewer credentials approve or send campaigns.
- Store credentials only through configured environment variable names. Do not
  log provider bodies, prompt contents or raw customer information.
- Default to offline sources and dry-run delivery for development. Real provider
  submissions, source accounts, scheduler installation and deployment require the
  operator's task authorization and complete client configuration.

Validation:

```sh
uv sync --frozen --extra dev
uv run --frozen pytest -q
uv run --frozen ruff check src tests
uv run --frozen ruff format --check src tests
```

Tests must use isolated temporary state and fake HTTP/model/provider boundaries.
Do not depend on live keys or mutate existing sample/output records in tests.
