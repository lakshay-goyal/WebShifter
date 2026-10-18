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

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** Service summaries, records and editorial previews.

**Avoid:** Wrapping every paragraph in a bordered box.

## Anatomy and inputs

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

## Dependencies and adoption

Shared tokens and base styles only.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1616)
