---
id: header
title: Site header
type: component
status: reference
version: 0.2.0
tags: [design-system, navigation]
---
# Site header

Provide site identity and primary navigation.

[Category index](../Navigation%20-%20Component%20Library.md) · [Runnable HTML](reference/header-reference.html) · [CSS](reference/header.css) · [Metadata](header.component.json)

## Choose this component

**Use:** Storefronts, agency sites and public applications.

**Avoid:** Treating a dense application command bar as the same composition.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| brand | Text or logo link to the site home. |
| navigation | Small set of destination links. |
| actions | Optional account/cart links. |

## Variants, states and behavior

Desktop expanded and mobile wrapped in this reference. Add disclosure navigation when collapse is needed.

Links navigate normally. The header reference uses wrapping rather than a hidden mobile menu, so it works without JavaScript.

## Accessibility

Use a named nav landmark and text alternative for a linked logo. Skip link precedes repeated navigation.

## Responsive and content rules

Wrap navigation at natural content widths. Never hide essential actions simply to fit a row.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-header-padding` | `--ss-space-4` |
| `border` | `--ss-color-border` |

Use theme tokens or the listed component variables. Preserve focus, contrast, target sizes and state labels. Check long copy, 320px, keyboard and both color modes.

## Dependencies and adoption

`cluster`

Export dependencies; implement once in the project runtime. Reference data is illustrative. Project acceptance and assistive-technology checks remain required.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1174)
