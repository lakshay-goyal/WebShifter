---
id: accordion
title: Accordion
type: component
status: reference
version: 0.1.0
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

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

Shared tokens and base styles only.

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
