# Agent instructions for this vault and its consumers

Read [Design System - Home.md](Design%20System%20-%20Home.md), then route by task. Do not ingest the entire vault for a single component edit. Start with [the vault map](Vault%20Map%20-%20Navigation.md) or `python3 tools/find.py QUERY` using [agent-index.json](agent-index.json). Follow [staged loading](guides/Agent%20Context%20Loading%20-%20Workflow.md). Per-reference metadata JSON is authoritative; the detailed catalog is generated. Load only selected contracts and their dependency closure.

## Building client applications

1. Read the project brief, client brand, target platform **and surface**, selected design-system version, and linked platform-vault notes. Resolve unknown platform names explicitly; “Kumas” in the source conversation is unspecified.
2. Inventory the screens and required layouts/components/patterns. Classify each as reuse, existing variant, adapter needed, or missing. Record the inventory before page implementation.
3. Read the relevant contracts and recursively load their catalog dependencies. Keep platform facts in the platform vault; do not invent API compatibility from HTML examples.
4. Start from the industry archetype (`python3 tools/find.py <industry>`, [archetypes](archetypes/Archetypes%20-%20Library.md)): its section blueprints, token preset, imagery and copy brief. Choose brand, mode and density; create a project theme by overriding semantic tokens, including the [expressive tiers](tokens/Expressive%20Token%20Tiers%20-%20Guide.md) (display type, shape, texture, tilt, motion), not only colour. Avoid hardcoded project colors in component source.
5. Build the required reusable project components first, adapting their syntax and lifecycle to the runtime. Verify keyboard behavior, responsive states and content extremes in isolation.
6. Assemble pages from those components and patterns. Connect actual data, routes, authorization, forms and server actions through the platform adapter.
7. Verify complete user flows, preserve supported platform behavior, and record exact version, source hashes and local customizations. Propose useful central improvements separately.

Project requirements and platform runtime constraints can require departures. Record the decision, reason, affected contracts and verification; never silently weaken keyboard/focus behavior, falsify live business data, or claim every platform surface accepts arbitrary CSS. Project-specific direction belongs in the project, not automatically in the agency core.

## Maintaining this repository

- Token sources are JSON under `tokens/` and `themes/`. Do not edit generated `assets/design-tokens.generated.css`, `assets/design-system-imports.generated.css`, `assets/design-system-bundle.generated.css`, `tokens/resolved-design-tokens.generated.json`, `previews/component-catalog.generated.js`, registry or WordPress generated mappings directly.
- Keep each component in `components/<category>/<id>/`, with `<Name> - Component.md`, `<id>.component.json`, and a `reference/` folder containing `<id>-reference.html`, `<id>.css`, and optional `<id>.js`. Layouts, patterns and page recipes use the matching descriptive suffix and metadata kind. Read [file naming conventions](governance/File%20Naming%20-%20Vault%20Guide.md).
- Update contract, canonical example, per-reference metadata and category router together. Build generates the catalog, navigation maps, agent index, CSS ownership index and registry; never edit those projections directly. Each new ID is unique; dependencies must form an acyclic graph.
- Scope CSS with `ss-` names. Prefer semantic tokens, native HTML, logical properties and progressive enhancement. Declare JavaScript requirements and do not initialize the same interaction twice.
- Document states actually implemented by the reference versus states required of an application adapter. Keep sample content clearly illustrative.
- Consumers check parity only against the agency default baseline: Shopify `apps/storefront/app/tokens.default.css` (client layer `client-theme.css`, selector `:root`), and WordPress `config/storefront-parity.json` (client palettes stay in their token fragment). Changing `agency-default-light` values is a breaking release for both boilerplates. Regenerate their baselines in the same change.
- Run `python3 tools/build.py` and `python3 tools/validate.py` after changes. Run relevant browser checks when behavior, themes, markup or composition changes. Record remaining manual/assistive-technology work accurately.
- Update [the changelog](governance/Design%20System%20-%20Changelog.md) and use [release rules](governance/Releases%20and%20Client%20Upgrades%20-%20Guide.md). Do not overwrite copied client customizations through automatic upgrades.
- Use the [contribution template](governance/Component%20Documentation%20-%20Authoring%20Template.md). Read [current status](governance/Design%20System%20Status%20and%20Roadmap.md) before describing adapters as shipped integrations.

Do not embed API keys, client personal data, production credentials or copyrighted unlicensed reference assets in this shared vault.
