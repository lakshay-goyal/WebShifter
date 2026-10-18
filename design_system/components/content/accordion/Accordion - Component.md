---
id: accordion
title: Accordion
type: component
status: reference
version: 0.2.0
tags: [design-system, content]
---
# Accordion

Group optional supporting content into native disclosures.

[Category index](../Content%20-%20Component%20Library.md) · [Runnable HTML](reference/accordion-reference.html) · [CSS](reference/accordion.css) · [Metadata](accordion.component.json)

## Choose this component

**Use:** FAQs, product care and secondary details.

**Avoid:** Required form fields, critical warnings or primary navigation.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| items | Unique visible summaries and content. |
| open | Optional starting open item. |
| multiple | Reference permits multiple open items. |

## Variants, states and behavior

Closed, open and focused. Browser owns details state.

Enter/Space toggles each summary. Reference keeps panels independent and usable without scripts.

## Accessibility

Native details/summary supplies disclosure semantics. Do not duplicate button roles or expanded state.

## Responsive and content rules

Long summaries wrap. Include headings outside the group when a section title is needed.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `--ss-accordion-padding` | `--ss-space-4` |
| `border / radius` | `--ss-color-border / --ss-radius-control` |

Use theme tokens or the listed component variables. Preserve focus, contrast, target sizes and state labels. Check long copy, 320px, keyboard and both color modes.

## Dependencies and adoption

Shared tokens and base styles only.

Export dependencies; implement once in the project runtime. Reference data is illustrative. Project acceptance and assistive-technology checks remain required.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1650)
