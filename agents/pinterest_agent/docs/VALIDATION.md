# Validation record — 2026-11-22

Verified in this standalone repository with Python 3.14.6. The package declares
Python 3.11+; other interpreter versions were not exercised in this session.

| Check | Result |
|---|---|
| Frozen offline dependency synchronization | Passed |
| `pytest -q` | 39 passed |
| `ruff check src tests` | Passed |
| `ruff format --check src tests` | Passed |
| Offline wheel and source-distribution build | Passed |
| Installed CLI: prepare portable handoff | Passed; one eligible synthetic product, one stock blocker |
| Installed CLI: individually approve, publish, inspect status | Passed; terminal dry run, no provider Pin receipt |
| Documentation relative links | Passed |

Tests cover workflow/factory extensions, catalog and research evidence, structured
OpenRouter grounding and bounded input, tenant scope, immutable approvals, current
product facts, mode/policy changes, persistent duplicate protection, transactional
claims, stale evidence and uncertain provider responses.

The dated examples contain synthetic merchant facts and placeholder URLs. Offline
artifacts are under ignored `var/`; distributable package files are under ignored
`dist/`. No model call, real Pinterest publication, native integration install,
storefront change, advertising spend or deployment was performed.

Account claiming, native synchronization and tag/Conversions API verification
remain external evidence tasks. SVG layouts require reviewed raster exports for
publication of the composed design. Advertising output is a proposal, not an ad
execution adapter. Distributed multi-host persistence is not implemented. OAuth
refresh, 429 backoff, the due-Pin scheduler, product events, analytics pulls and
2:3 creatives (2026-11-28) are verified only against mocked Pinterest/plugin
transports and synthetic images. Fixture and HTTP-mock verification does not establish real account
eligibility or production API compatibility.

Reproduce from this directory:

```sh
uv sync --frozen --extra dev
uv run --frozen pytest -q
uv run --frozen ruff check src tests
uv run --frozen ruff format --check src tests
uv build
```

## Authorized boilerplate integration follow-up

The later user request authorized the two plugins in both boilerplates and the
HTTP bridge in this repository, superseding the initial standalone-only scope above.
Final Python suite: **51 passed**; Ruff lint/format and wheel/source builds passed.
See [HTTP integration](BOILERPLATE_HTTP_INTEGRATION.md) for runtime configuration.
Integration verification: 12 Shopify plugin tests, 21 WordPress boundary checks,
Shopify typecheck and production build, isolated WordPress loader health/feed boot,
standard ZIP-reader interoperability and synthetic connected browser checks passed.
No live merchant activation or paid service calls were performed. Remote Shopify
validation was blocked by automatic review due to private-source transmission risk.
