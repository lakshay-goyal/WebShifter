# Component contribution template

[Governance](Design%20System%20Maintenance%20-%20Overview.md)

Copy this structure into a new `components/<category>/<id>/<Name> - Component.md`; replace every placeholder. Keep the finished note focused enough to load independently, typically 150–350 words. Split complex adapter or interaction details into linked focused notes instead of making one enormous contract.

```markdown
---
id: stable-id
title: Human name
type: component
status: draft
version: 0.1.0
---
# Human name

Purpose in one sentence.

## Choose this component
Use / avoid; link alternatives.

## Anatomy and inputs
Slots, required values, defaults, data ownership and unique ID rules.

## Variants, states and behavior
Supported variants; exact reference coverage; keyboard, pointer,
focus, dismissal, asynchronous state and failure behavior.

## Accessibility
Semantics, names, labels, focus, announcements and verification.

## Responsive and content rules
Narrow view, wrapping, long text, missing data, localization.

## Customize
Semantic tokens, local CSS variables, editable structural properties.

## Dependencies and adoption
Dependency IDs, native adapter guidance, limitations and source links.
```

## Files to add

- `<id>.component.json`: ID/title/kind/category/status/version/doc/html/css/optional js/metadata/dependencies plus structured `props`, `states`, `slots`, `customization` and `commerceUse` metadata (0.3.0+). Include schemaVersion: 1, unique order, aliases and a concise summary; this metadata generates the catalog entry.
- `reference/<id>-reference.html`: standalone page using shared CSS, plus an isolated `data-reference` section so the exporter can extract it.
- `reference/<id>.css`: namespaced Tailwind `@apply` source, no duplicated token values.
- `reference/<id>.js`: optional isolated reference logic, with lifecycle adaptation documented.

Compile through `assets/tailwind.css`; never serve `@apply` source directly. Add a Figma representation and mapping for the maintained reference state. Match existing metadata shape; update per-reference metadata and category links; let the build generate `design-system.catalog.json`. Run the build before testing so the generated CSS/catalog/registry include the new component. Add meaningful interaction checks when a behavior contract needs proof.
