---
title: "UI and design consistency"
type: "topic"
updated: "2026-11-11"
status: "guidance"
summary: "Generate UI from the existing theme and token contract before introducing a new visual system."
sources: ["theme-handbook", "global-settings", "theme-assets"]
repo_paths: ["wordpress/themes/agency-block-theme", "packages/design-tokens/README.md", "packages/design-tokens/tokens.json"]
tags: ["wordpress", "03-theme"]
api_versions: []
---

# UI and design consistency

## Ownership

The theme owns appearance; service modules own business behavior. First search the existing templates, parts, patterns, CSS, and three agency editor blocks. Reuse a core block or pattern for ordinary layout. Create a custom block when the content/editor interaction has a reusable contract, rather than for every visual section.

The canonical design values live in `packages/design-tokens/tokens.json`. The generator produces CSS, theme settings, React, and Native outputs. Those outputs are available but are not proof that every consumer imports them. The theme currently defines its own token-compatible `theme.json`; applying a generated fragment is an explicit reviewed step.

## Local visual contract

Use semantic color slugs `base`, `contrast`, `primary`, `primary-hover`, `secondary`, `tertiary`, `muted`, `surface`, `border`, `success`, `danger`. Keep spacing slugs `10`–`80`, font families `body`/`display`/`mono`, and size slugs `small` through `xxx-large`. Layout content/wide widths are 720px/1200px in the inspected theme. Do not introduce fresh raw colors or arbitrary spacing for a component when an existing semantic value expresses the intent.

## A component's complete contract

Specify purpose, content shape, empty/error/loading/success states, keyboard behavior, focus, heading level, responsive composition, image behavior, permissions, and service dependencies. Use the same classes and token references in editor and front end. An editor preview is not runtime proof, and a screenshot cannot prove authorization.

Check mobile/tablet/desktop, long titles, empty content, no-JS behavior where supported, 200% zoom, keyboard order, and reduced motion. A header mini-cart also depends on the chosen cart refresh mechanism; a forms section depends on server validation and mail behavior. Follow [[09-Playbooks/Build a WordPress UI]] for implementation.

## Official sources

- [theme-handbook](https://developer.wordpress.org/themes/) · [[90-Sources/theme-handbook]]
- [global-settings](https://developer.wordpress.org/themes/global-settings-and-styles/) · [[90-Sources/global-settings]]
- [theme-assets](https://developer.wordpress.org/themes/core-concepts/including-assets/) · [[90-Sources/theme-assets]]

## Repository evidence

- [wordpress/themes/agency-block-theme](<../../wordpress/themes/agency-block-theme>)
- [packages/design-tokens/README.md](<../../packages/design-tokens/README.md>)
- [packages/design-tokens/tokens.json](<../../packages/design-tokens/tokens.json>)

## Client-specific design gate (2026-11-11)

Harness v2.1.1 requires `.agents/harness/DESIGN.md` and the client-bound design
contract before approval. Audience evidence, gender relevance (separate from product
genre), non-color brand choices, actual adapter parameters and responsive/state
proof participate in design and delivery gates. See `docs/architecture/design-system-audit.md`
for closure of the adapter/token-hook findings and scoped runtime/browser evidence.
Client-specific approval and live provider acceptance remain per-project gates.

## Component audit closure (2026-11-11)

Resolved the audited Hero layout/tone differences through a tested shared intent
contract and native slot mappings; exposed the fixed Hero/Button values as tokens;
documented consumed hooks across all WordPress families; and added explicit
ProductGrid request states. See `docs/architecture/design-system-audit.md` and the
component package README for regression commands and browser fixture scope.
