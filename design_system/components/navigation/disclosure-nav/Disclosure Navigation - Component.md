---
id: disclosure-nav
title: Disclosure navigation
type: component
status: reference
version: 0.3.0
tags: [design-system, navigation]
---
# Disclosure navigation

Reveal a small group of navigation links.

[Category index](../Navigation%20-%20Component%20Library.md) · [Runnable HTML](reference/disclosure-nav-reference.html) · [CSS](reference/disclosure-nav.css) · [Metadata](disclosure-nav.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** mobile menu groups, footer and sidebar link indexes, grouped help or policy links.

**Avoid:** application command menus that need `role="menu"` and arrow-key semantics; use a real menu pattern there.

| Need | Variant |
| --- | --- |
| Grouped index with its own visible edge | `bordered` (default) |
| Group inside a card, drawer or tinted surface | `soft` |
| Inline-start accent for dense sidebars | `rail` |
| Grouped links for a mobile menu | any variant, placed inside the site header or drawer |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-disclosure--*` | `bordered`, `soft` or `rail`; default is `bordered`. |
| summary | First child of the `<details>` element; the group name and the only toggle. |
| panel | Any normal-flow content — usually `ul.ss-disclosure-list` of `a.ss-disclosure-link`. |
| `open` | Native `<details open>` attribute; the single source of expanded state. |
| `data-open` / `.ss-disclosure-head` | Appearance-only hooks for static previews and server-rendered closed states. Not used by the live component. |

## Variants, states and behavior

The component is native `<details>`/`<summary>`: closed, open, hover and focus-visible come from the
browser, and the marker is a CSS chevron that rotates on open. The reference shows all three
treatments, the closed/open pair, hover on the summary and a link row, and the keyboard rules.

Enter or Space on the summary toggles the group. Escape inside the panel closes it and returns focus
to the summary; this is the only scripted behavior, implemented in [disclosure-nav.js](reference/disclosure-nav.js).
Links navigate normally. The panel stays in normal document flow, so opening it never overlaps other
content — positioning it over content would need additional overlap testing.

## Accessibility

Use ordinary navigation links, not `role="menu"`; native `<details>` owns the expanded state, so do
not add a second `aria-expanded` source. Keep the summary first. The panel text sizes and colors come
from tokens, and the accent rail is never the only signal of state — the marker and summary color
change too. Focus-visible uses the shared 3px outline from the foundation.

## Responsive and content rules

The summary is at least one control height (44px) tall and every link row matches it, which keeps
touch targets honest in drawers. Long labels wrap. The rail variant only adds inline-start space, so
it still fits a 320px viewport. Never hide essential destinations inside a closed disclosure on
desktop without a visible alternative.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-disclosure-padding` | `--ss-space-4` | Padding inside every variant. |
| `--ss-disclosure-radius` | `--ss-component-disclosure-nav-border-radius` | Corner radius; `rail` sets `0`. |
| `--ss-disclosure-background` | `transparent` | Root fill; `soft` uses the subtle surface. |
| `--ss-disclosure-border-color` | `--ss-color-border` | Outer edge; transparent for `soft` and `rail`. |
| `--ss-disclosure-divider-color` | `--ss-color-border` | Rule between the summary and the link list. |
| `--ss-disclosure-head-color` | `--ss-color-text` | Summary text color. |
| `--ss-disclosure-open-color` | `--ss-color-action` | Summary color while open. |
| `--ss-disclosure-link-background-hover` | `--ss-color-surface-subtle` | Link row hover fill. |

## Dependencies and adoption

Shared tokens and base styles only. Copy this reference with its dependency closure using
[the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md);
load the shared CSS once. Reference status means an executable starting point, with project
integration and assistive-technology acceptance still required. Platform adapters are separate from
this canonical HTML. The JavaScript in [disclosure-nav.js](reference/disclosure-nav.js) implements
the local interaction; initialize it after markup and dispose listeners when your runtime unmounts it.

## Source

Interaction reference: [WAI disclosure pattern](https://www.w3.org/WAI/ARIA/apg/patterns/disclosure/). Agency styling and composition are local decisions.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1290)
