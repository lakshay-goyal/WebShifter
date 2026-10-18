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

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** FAQs, product care and secondary details.

**Avoid:** Required form fields, critical warnings or primary navigation.

## Anatomy and inputs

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

## Dependencies and adoption

Shared tokens and base styles only.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1650)
