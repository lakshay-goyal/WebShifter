# Load context by task stage

[Vault map](../Vault%20Map%20-%20Navigation.md) · [Runtime skills](Repository%20Skills%20-%20Runtime%20Guide.md)

1. **Discovery:** `python3 tools/find.py popup` reads the compact index. Exact ID, title and alias take precedence. Multiple matches require choosing an ID. An industry query (`furniture`, `office chairs`, `sparkling water`) returns the matching [archetype](../archetypes/Archetypes%20-%20Library.md). A miss returns `suggestions`, the nearest expressive primitives to compose from. If none fit, build a bespoke client section and propose a contract. Never present it as a shipped component.
2. **Planning:** `python3 tools/context.py --id product-page --stage planning` lists the selected contracts in dependency order and the shared adoption guide. Inventory reuse, variants, adapters and gaps before building pages. No reference HTML/CSS/JS is needed yet.
3. **Implementation:** add `--stage implementation` or `--manifest /path/to/client-project.manifest.json`. This adds the selected source and theme JSON. Read the listed files; the command does not concatenate the vault. Real platform/version/surface and linked platform-vault evidence are still required.
4. **Verification:** add `--stage verification --workflow validate-ui`; run the applicable build, static, browser and actual runtime checks. Raw QA is available explicitly with `tools/find.py --text --mode qa QUERY`.

`--workflow` accepts find-component, build-page, add-component, modify-theme, validate-ui and adapt-platform. For a new component use `--workflow add-component` without an existing ID. Theme ownership: `python3 tools/find_style.py 'action color' --brand agency-default --mode dark`. Platform guidance: `--workflow adapt-platform --platform shopify --id product-page`; this is guidance, not platform certification.

`--files` prints only paths. `--cache /private/tmp/client-reads.json --write-cache` records file SHA-256 values; later calls omit unchanged paths from `load`. A cache means already read in the same working context, not remembered after context loss. Clear it after a session reset. Never use the file list alone as evidence of reading or testing.

Dependencies: `python3 tools/dependencies.py --id product-page --mode graph`. `--manifest` unions layouts, components, patterns and templates, deduplicates shared dependencies and rejects unknown IDs/cycles. `--reverse` reports affected consumers for maintenance. Export shares this resolver: `python3 tools/export.py --id product-page --mode summary` previews selection without writing.

Retrieval exclusions live in [configuration](../agent-retrieval.config.json), enforced by `find.py --text`. Generated bundles, registries, QA logs, migration history and large Figma snapshots stay available through explicit qa/export/history/figma modes. This configuration does not claim to control every agent runtime or editor index.

Per-reference metadata JSON owns identity, paths, dependencies, status, version, aliases and summary. [System configuration](../design-system.config.json) owns system settings and profile roots. Build generates catalog, compact index, hierarchical maps, CSS ownership and distribution projections. Edit their sources, then build and validate. Schema version 1 is enforced by `tools/vault.py`; generated freshness is checked by validation.
