---
id: link
title: Link
type: component
status: reference
version: 0.2.0
tags: [design-system, actions]
---
# Link

Navigate to a resource with a meaningful destination.

[Category index](../Actions%20-%20Component%20Library.md) · [Runnable HTML](reference/link-reference.html) · [CSS](reference/link.css) · [Metadata](link.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** Pages, downloads, inline references and in-page sections.

**Avoid:** Commands that change local state.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| label | Describes destination in context. |
| href | Required destination; no javascript: URLs. |
| external | New tab is optional and announced when used. |

## Variants, states and behavior

Default, hover, focus and current-page states. Inline links stay underlined. A button-styled anchor remains a link.

Enter navigates. Browser open-in-tab, copy-link and history behavior must remain available.

## Accessibility

Keep destination understandable from surrounding text. Add aria-current="page" only for the current navigation destination.

## Responsive and content rules

Long URLs wrap with overflow-wrap. Avoid repeating “Read more” without a specific accessible name.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `color` | `--ss-color-action` |
| `text underline offset` | `0.2em; project style override` |

## Dependencies and adoption

Shared tokens and base styles only.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=3-46)
