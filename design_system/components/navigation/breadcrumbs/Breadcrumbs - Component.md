---
id: breadcrumbs
title: Breadcrumbs
type: component
status: reference
version: 0.1.0
tags: [design-system, navigation]
---
# Breadcrumbs

Show a page’s position within a hierarchy.

[Category index](../Navigation%20-%20Component%20Library.md) · [Runnable HTML](reference/breadcrumbs-reference.html) · [CSS](reference/breadcrumbs.css) · [Metadata](breadcrumbs.component.json)

## Choose this component

**Use:** Nested product categories, content and administration.

**Avoid:** Representing browsing history or a single-level site.

## Anatomy and inputs

The reference HTML is the canonical anatomy. Preserve its meaningful elements and label/control relationships when translating it. Replace sample copy, IDs and destinations for the project.

| Input / slot | Contract / default |
| --- | --- |
| items | Ordered ancestors with URLs. |
| current | Last item text or aria-current=page link. |

## Variants, states and behavior

Ancestor links and current page. There is no disabled breadcrumb state.

Each ancestor navigates. Do not infer the trail from browser history.

## Accessibility

Wrap an ordered list in nav labelled Breadcrumb. Decorative separators stay out of the accessible name.

## Responsive and content rules

Wrap long trails rather than clip them; an abbreviated middle must remain accessible.

## Customize

| Property or local variable | Default token / rule |
| --- | --- |
| `gap` | `--ss-space-2` |
| `font size` | `--ss-type-small` |

Change shared values through the selected theme; use the listed local variables on the component root for a scoped adjustment. For other CSS properties, edit the named class in a project adapter stylesheet. Keep selectors namespaced, avoid positional selectors, and document structural variants. See [customization](../../../themes/Fonts%20Colors%20and%20CSS%20-%20Customization%20Cookbook.md).

Preserve behavior when restyling: visible focus, readable content, target sizes, state cues and labels are part of the contract. Verify long copy, keyboard use, 320px width, both modes and both brands after an override.

## Dependencies and adoption

Shared tokens and base styles only.

Copy this reference with its dependency closure using [the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md); load the shared CSS once. Reference status means an executable starting point, with project integration and assistive-technology acceptance still required. Platform adapters are separate from this canonical HTML. No custom JavaScript is required for the demonstrated structure.
