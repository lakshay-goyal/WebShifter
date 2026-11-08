# ADR 0001 — Service blocks instead of a universal install

**Status:** accepted

## Context

The agency needs a reusable WordPress baseline, but clients differ materially:
some need WooCommerce, some need CRM webhooks, some need headless delivery, some
need AI/MCP, and many need none of those. A single "everything installed"
template creates maintenance load, a larger attack surface and settings that no
one understands.

At the same time, copying files by hand per client causes drift.

## Decision

Represent every service as a self-contained **block**:

- `module.json` declares metadata, requirements, typed settings and presets.
- PHP lives in the block, loaded as a must-use plugin by a generated loader.
- The CLI resolves a client composition and writes only the selected blocks.
- `scaffold` creates a standalone client repository from that composition.
- Theme and design tokens stay separate from business behaviour.

The repository is the catalogue; a client install is a composition.

## Consequences

Positive:

- Smallest possible client install; unused services are absent.
- Values are tunable per client without code changes.
- Composition is reviewable (`plan`), testable (`validate`, `lint`) and portable
  (`scaffold`).
- Business logic survives theme changes.
- Shared blocks can later be versioned and published internally.

Negative:

- A generated loader adds one indirection layer.
- Blocks cannot rely on activation hooks and must be defensive about optional
  plugins.
- The catalogue must be curated; adding every idea as a block recreates the
  kitchen sink.

## Alternatives considered

- **One universal plugin** — rejected: every client carries every feature.
- **One plugin per micro-feature** — rejected: too many activation surfaces.
- **Copy a folder per client and edit by hand** — rejected: drift and no
  reproducible composition.
- **WordPress Multisite for all clients** — rejected: shared users, core and
  blast radius; unsuitable for unrelated clients.

## Rules that follow

- Every block must declare `requires`, `conflicts`, `settings` and presets.
- A setting must be read by the block; no decorative configuration.
- Optional plugins are guarded with `class_exists` / `function_exists`.
- Secrets use environment variables and `sensitive: true`.
- The generated `agency/` directory and `agency-loader.php` are never edited.
