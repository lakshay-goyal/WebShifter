---
id: rating
title: Rating summary
type: component
status: reference
version: 0.2.0
tags: [design-system, commerce]
---
# Rating summary

Summarize genuine review scores and counts.

[Category index](../Commerce%20-%20Component%20Library.md) · [Runnable HTML](reference/rating-reference.html) · [CSS](reference/rating.css) · [Metadata](rating.component.json)

## Choose this component

**Use:** Products with real review data.

**Avoid:** Invented ratings, undisclosed sample proof or an editable rating input.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| score / maximum | Valid numeric aggregate. |
| count | Real review count. |
| destination | Link to reviews if present. |

## Variants, states and behavior

Rated and no-reviews; hide decorative stars for empty counts.

Link navigates to review content. Editable rating controls require a radio-group contract.

## Accessibility

Provide full text score and count. Stars are decorative and hidden from assistive technology.

## Responsive and content rules

Keep the text readable when stars are unavailable. Localize plural forms.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `star color` | `--ss-color-action` |
| `size` | `--ss-type-body` |

Use theme tokens or the listed component variables. Preserve focus, contrast, target sizes and state labels. Check long copy, 320px, keyboard and both color modes.

## Dependencies and adoption

Shared tokens and base styles only.

Export dependencies; implement once in the project runtime. Reference data is illustrative. Project acceptance and assistive-technology checks remain required.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1948)
