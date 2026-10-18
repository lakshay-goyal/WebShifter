---
id: tabs
title: Tabs
type: component
status: reference
version: 0.3.0
tags: [design-system, navigation]
---
# Tabs

Switch among peer content panels within the same page.

[Category index](../Navigation%20-%20Component%20Library.md) · [Runnable HTML](reference/tabs-reference.html) · [CSS](reference/tabs.css) · [Metadata](tabs.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** product details, care and shipping panels; collection view switches; merchandised quick filters.

**Avoid:** primary navigation, and content that must be read or printed together — hidden panels are invisible to find-in-page.

| Need | Variant |
| --- | --- |
| Product page panels with a shared rule | `underline` (default) |
| Two or three short options on a tinted track | `segmented` |
| Filter-like chips above a result grid | `pills` |
| Static preview or server-rendered selection | `data-selected` / `.ss-tab--selected` (appearance only) |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-tabs` | Root hook for [tabs.js](reference/tabs.js); adds `role="tablist"`, `role="tab"` and `role="tabpanel"`. |
| `data-variant` / `ss-tabs--*` | `underline`, `segmented` or `pills`. |
| `ss-tabs-list` | Container of the tab buttons; receives `role="tablist"` and the `aria-label` that names the set. |
| `ss-tab` | One button per panel, with `id` and `aria-controls` pointing at its panel. |
| `ss-tab-panel` | One `<section>` per tab, with `id` and `aria-labelledby` pointing back at the tab. |
| `aria-selected` | Set by the script; exactly one tab is selected. |
| `data-selected` / `ss-tab--selected` | Appearance-only, for static previews and server-rendered states. |

## Variants, states and behavior

The three variants share one structure and one keyboard model. The reference shows each appearance,
selected, hover and focus-visible states, the keyboard map, and the no-JavaScript fallback.

Manual activation is deliberate: `ArrowLeft`/`ArrowRight` and `Home`/`End` move focus only, and
`Enter`, `Space` or a click activates. That keeps a panel with a form or a long description from
being torn down while someone is still reading it. The inactive panel is hidden with the `hidden`
attribute, and the panel is focusable so `Tab` can enter it.

Without JavaScript every panel stays visible and readable — the script is what hides the inactive
ones after it initialises. Two panels is the tested composition; a project that needs a third keeps
the first two ids stable and adds its own tab and panel pair.

## Accessibility

JavaScript supplies `role="tablist"`, `role="tab"`, `role="tabpanel"` and roving `tabindex`; the
`aria-controls`/`aria-labelledby` pair preserves the tab-to-panel relationship, and `aria-selected`
is the single source of selected state. Give the list an `aria-label` naming the set (“Product
information”), and never leave a tab without a panel. Focus-visible uses the shared 3px outline; the
selected tab is styled by paint and weight, not by color alone.

## Responsive and content rules

The tab list wraps instead of scrolling, so labels stay readable at 320px; keep labels to one or two
words. Panels keep `min-inline-size:0` and allow long tokens to wrap. Vertical tab sets are not part
of this reference: implementing one means adding Up/Down keys and `aria-orientation="vertical"`
together, not just rotating the list.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-tab-radius` | `--ss-radius-control` | Tab radius; `pills` uses the pill radius. |
| `--ss-tab-padding-x` | `--ss-control-padding-x` | Inline padding of every tab. |
| `--ss-tabs-gap` | `--ss-component-tabs-gap` | Space between tabs. |
| `--ss-tab-accent` | `--ss-color-action` | Selected underline color in the underline variant. |
| `--ss-tab-color` | `--ss-color-text-muted` | Resting label color. |
| `--ss-tab-color-hover` | `--ss-color-text` | Hover label color. |
| `--ss-tab-background` | `transparent` | Resting fill. |
| `--ss-tab-background-hover` | `transparent` | Hover fill; `segmented` uses the surface. |
| `--ss-tab-selected-background` | `transparent` | Selected fill; `pills` uses the action color. |
| `--ss-tab-selected-color` | `--ss-color-text` | Selected label color. |

## Dependencies and adoption

Shared tokens and base styles only. Copy this reference with its dependency closure using
[the agent workflow](../../../guides/Component%20First%20Development%20-%20Agent%20Workflow.md);
load the shared CSS once. Reference status means an executable starting point, with project
integration and assistive-technology acceptance still required. Platform adapters are separate from
this canonical HTML. The JavaScript in [tabs.js](reference/tabs.js) implements the local interaction;
initialize it after markup and dispose listeners when your runtime unmounts it — it guards against
double initialization on the root.

## Source

Interaction reference: [WAI-ARIA tabs pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/). Agency styling and composition are local decisions.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=5-1250)
