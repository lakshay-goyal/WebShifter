# Version 0.2.1 — navigation and context

[Audit](../governance/Notion%20Navigation%20-%20Audit.md) · [Changelog](../governance/Design%20System%20-%20Changelog.md)

All 73 public IDs, component source paths, themes, markup, styles, scripts and dependency closures remain compatible with 0.2.0. The system package/config version is 0.2.1; individual reference/design versions remain 0.2.0. No client customizations are automatically overwritten.

Maintainer migration: edit per-reference metadata and `design-system.config.json`, then build. The catalog, compact index, maps, ownership map and distribution registries are projections. Metadata schema 1 adds required `order`, `aliases` and `summary`; validation rejects stale projections, missing paths, duplicate IDs/order/aliases and dependency cycles. Existing category routers remain human-maintained.

Consumers: discovery starts with `agent-index.json` or `tools/find.py`; planning loads selected contracts and the shared adoption guide. Detailed catalog consumers can keep their existing shape. Export accepts templates and `--id`; summary/graph/selected-files modes write nothing. Pin the intended source version in each client manifest; export rejects a mismatched version or nonempty output directory. Do not bulk replace deployed client source.

Codex skills are repository-local and need discovery by the client runtime. Default source search exclusions apply to the supplied CLI, not every editor or agent. Benchmark results are offline retrieval payload measurements. Live model sessions and fresh-session skill activation remain pending.

Figma's native design library stays at visual version 0.2.0. Documentation provenance was refreshed using a guarded tool that refuses changed HTML/CSS/JS or resolved tokens. No new native design capture or remote Figma edit was needed for this documentation/tooling release.
