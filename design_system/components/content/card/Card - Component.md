---
id: card
title: Card
type: component
status: reference
version: 0.2.0
tags: [design-system, content]
---
# Card

Group a coherent unit of content and optional actions.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/card-reference.html) · [CSS](reference/card.css) · [Metadata](card.component.json)

## Choose this component

**Use:** Service summaries, records and editorial previews.

**Avoid:** Wrapping every paragraph in a bordered box.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| heading | Meaningful heading at the surrounding level. |
| body / media | Optional content slots. |
| actions | Explicit links or buttons. |

## Variants, states and behavior

Plain, bordered and raised are composition choices. Reference shows bordered with optional local shadow.

Container is not inherently interactive. Keep nested actions independent; do not nest buttons in links.

## Accessibility

Use article only for independently meaningful content. Heading and link text describe the item.

## Responsive and content rules

Cards stretch with content. Keep action alignment in a grid without truncating descriptions.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-card-padding` | `--ss-card-padding` (semantic token, overridable locally) |
| `--ss-card-radius` | `--ss-radius-card` |
| `--ss-card-shadow` | `none` |

Use theme tokens or the listed component variables. Preserve focus, contrast, target sizes and state labels. Check long copy, 320px, keyboard and both color modes.

## Dependencies and adoption

Shared tokens and base styles only.

Export dependencies; implement once in the project runtime. Reference data is illustrative. Project acceptance and assistive-technology checks remain required.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1616)
