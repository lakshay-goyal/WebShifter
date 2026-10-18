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

## Choose this component

**Use:** Pages, downloads, inline references and in-page sections.

**Avoid:** Commands that change local state.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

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

Use theme tokens or the listed component variables. Preserve focus, contrast, target sizes and state labels. Check long copy, 320px, keyboard and both color modes.

## Dependencies and adoption

Shared tokens and base styles only.

Export dependencies; implement once in the project runtime. Reference data is illustrative. Project acceptance and assistive-technology checks remain required.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=3-46)
