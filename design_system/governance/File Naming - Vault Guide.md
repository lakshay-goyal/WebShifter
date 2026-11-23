# File naming for readable Obsidian graphs

[Home](../Design%20System%20-%20Home.md) · [Maintenance](Design%20System%20Maintenance%20-%20Overview.md)

Every knowledge note has a unique, descriptive filename. Put the subject first and its role second, separated by ` - `. A graph node should make sense without displaying its folder path. Keep the existing folders for progressive navigation.

| File role | Convention | Example |
| --- | --- | --- |
| Component contract | `<Name> - Component.md` | `Button - Component.md` |
| Layout primitive | `<Name> - Layout.md` | `Responsive Grid - Layout.md` |
| Composed pattern | `<Name> - Pattern.md` | `Product Purchase Panel - Pattern.md` |
| Page recipe | `<Name> - Page Recipe.md` | `Product Detail Page - Page Recipe.md` |
| Category router | `<Category> - Component Library.md` | `Forms - Component Library.md` |
| Pattern router | `<Category> - Pattern Library.md` | `Commerce - Pattern Library.md` |
| Foundation | `<Subject> - Foundation.md` | `Typography - Foundation.md` |
| Theme | `<Brand> - Theme.md` | `Agency Default - Theme.md` |
| Platform adaptation | `<Platform and Surface> - Adapter.md` | `Shopify Storefront Theme - Adapter.md` |
| Working guide | `<Task> - Guide.md` or a specific role | `Client Project Setup - Guide.md` |
| Release | `Version <version> - Release Notes.md` | `Version 0.1.0 - Release Notes.md` |

Use Title Case with ordinary spaces for Markdown. Keep names concise while distinguishing nearby concepts. Avoid generic `index.md`, `template.md`, `sources.md`, and repeated short filenames in different folders. Preserve correct product capitalization, such as WordPress and WooCommerce.

For executable source, use lowercase kebab-case with its component ID: `button-reference.html`, `button.css`, `button.js`, `button.component.json`. A layout uses `<id>.layout.json`; patterns and page recipes use `.pattern.json` and `.template.json`. Token files identify brand and mode, such as `editorial-dark.tokens.json`. Generated artifacts include `.generated` where practical.

`AGENTS.md`, `README.md`, `package.json`, `package-lock.json`, `.gitignore`, Obsidian configuration filenames and the browser's default `previews/index.html` keep their conventional names for tooling. Their links lead into the descriptively named vault.

When renaming a file, update relative links, metadata, catalog paths, script references and generated-output writers. Use percent-encoded spaces in ordinary Markdown URLs. Keep component IDs stable; filenames are for discovery, IDs are for dependency resolution. Rebuild and validate afterward. Validation rejects duplicate Markdown basenames ignoring capitalization, preventing ambiguous graph labels.

See [the filename migration](migrations/Descriptive%20File%20Names%20-%20Migration.md) for the old-to-new path record.

Runtime exception: `.agents/skills/<unique-skill-name>/SKILL.md` uses the filename required by Codex. These are workflow entry points, not ambiguous Obsidian knowledge-note names. Validation exempts only this exact path shape.
