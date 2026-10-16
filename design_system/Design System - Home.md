---
aliases: [Agency Design System, Design System Home, Starter Shifter UI]
tags: [design-system, router]
version: 0.1.0
---
# Starter Shifter agency design system

This vault is the shared design authority for agency applications: **tokens → layouts → components → patterns → pages → platform implementations**. Open this directory as an Obsidian vault. All navigation uses ordinary relative links, so an agent can read the same files without Obsidian.

Version **0.1.0** is an initial reference library. The defaults are proposed agency conventions based on the supplied conversation, not approved client branding. The green default and plum editorial theme demonstrate portability. Do not treat either as mandatory for every client.

File names use the subject and role so graph nodes are readable on their own. See [the naming guide](governance/File%20Naming%20-%20Vault%20Guide.md) for examples and future additions.

## Start with the task

| Task | Read first | Then |
| --- | --- | --- |
| Build an application | [Agent rules](AGENTS.md) | [Component-first workflow](guides/Component%20First%20Development%20-%20Agent%20Workflow.md) |
| Find a UI element | [Component library](components/Components%20-%20Library.md) | Category → component → `reference/` |
| Change fonts, colors or radius | [Customization cookbook](themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md) | [Token map](tokens/Design%20Tokens%20-%20Guide.md) |
| Compose a page | [Patterns](patterns/Patterns%20-%20Library.md) | [Page recipes](templates/Page%20Recipes%20-%20Library.md) |
| Work in Shopify | [Shopify theme adapter](adapters/shopify-theme/Shopify%20Storefront%20Theme%20-%20Adapter.md) | Your separate Shopify platform vault |
| Work in WordPress/WooCommerce | [WordPress adapter](adapters/wordpress-block-theme/WordPress%20and%20WooCommerce%20-%20Adapter.md) | Exact theme/plugin platform notes |
| Work in Odoo or another runtime | [Adapter router](adapters/Platform%20Adapters%20-%20Overview.md) | Confirm surface and version |
| Add a component | [Contribution process](governance/Adding%20and%20Improving%20Components%20-%20Contribution%20Guide.md) | [Authoring template](governance/Component%20Documentation%20-%20Authoring%20Template.md) |
| Upgrade a client application | [Release and adoption](governance/Releases%20and%20Client%20Upgrades%20-%20Guide.md) | Project manifest and local changes |

## What each file owns

- **Token JSON** owns reusable values. `assets/design-tokens.generated.css` and resolved token snapshots are generated; edit the source, then rebuild.
- **Component Markdown** owns purpose, anatomy, inputs, states, responsive rules and acceptance expectations. A component has its own category folder and `reference/` subfolder.
- **HTML/CSS/JS** provides runnable vanilla references. Framework implementations preserve these contracts while using native platform mechanisms.
- **Themes** select a visual identity. Brand, color mode and density are independent choices. A composition change is a named variant, not an accidental theme override.
- **Platform vaults** own runtime APIs, installation details and version-specific constraints. This vault owns design intent and adaptation rules.
- **Project manifests** record chosen version, theme, surface, components and intentional deviations. They keep copied source traceable.

## Try the references

Open [the catalog](previews/index.html) in a browser. It works from disk without external fonts, images or a CDN; a local server is preferable for consistent browser testing. Search the library, select an example, change theme controls and copy the CSS overrides.

```sh
npm run build
npm run validate
npm run preview
```

Visit `http://127.0.0.1:4173/previews/`. Building and validation use Python 3.10+ and the standard library; npm is a convenience runner. Browser checks need the optional development packages: `npm ci`, then `npx playwright install chromium`, then `npm run test:browser` against the local server. You can select an existing compatible Chromium browser with `SS_BROWSER=/path/to/browser`; the checker also falls back to installed Brave on this Mac.

## Adopt into a project

1. Copy [the project template](projects/_template/Project%20Manifest%20-%20Template%20Guide.md) into the client repository and fill its manifest.
2. Inventory required components before implementing pages. Select existing contracts, variants or explicit gaps.
3. Export the dependency closure with [the source distribution tool](registry/Component%20Source%20Distribution%20-%20Guide.md).
4. Adapt reusable components in the project and verify them in isolation before page assembly.
5. Connect real platform data and verify complete flows. Record the adopted version and local differences.

Central changes become releases; they do **not** remotely alter deployed client applications. Each project explicitly adopts a version and reviews conflicts. Read [the architecture decision](governance/decisions/Decision%200001%20-%20Portable%20Core%20and%20Native%20Adapters.md) for the rationale and [sources](references/Design%20System%20Research%20-%20Official%20Sources.md) for dated external evidence.

[Foundations](foundations/Foundations%20-%20Overview.md) · [Guides](guides/Agent%20Workflows%20-%20Overview.md) · [Maintenance](governance/Design%20System%20Maintenance%20-%20Overview.md) · [Current release](releases/Version%200.1.0%20-%20Release%20Notes.md) · [Machine catalog](design-system.catalog.json)
