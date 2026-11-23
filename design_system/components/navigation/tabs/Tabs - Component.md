---
id: tabs
title: Tabs
type: component
status: reference
version: 0.5.0
tags: [design-system, navigation]
---
# Tabs

Switch among peer content panels within the same page.

[Category index](../Navigation%20-%20Component%20Library.md) · [Runnable HTML](reference/tabs-reference.html) · [CSS](reference/tabs.css) · [Metadata](tabs.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** product details, care and shipping panels; collection view switches; merchandised quick filters.

**Avoid:** primary navigation, and content that must be read or printed together — hidden panels are invisible to find-in-page.

| Need | Variant | Typical copy |
| --- | --- | --- |
| Product page panels with a shared rule | `underline` (default) | Details, Care, Shipping |
| Two or three short options on a tinted track | `segmented` | Grid, List |
| Filter-like chips above a result grid | `pills` | All, In stock, On sale |
| Snap-scrolling pill row for mobile category filters | `chips` | All, Totes, Bags, Travel |
| Long label row that must not squeeze its neighbours | `data-scroll` | New arrivals, Gift cards |
| Dense desktop toolbars | `data-size="sm"` | — |
| Default 44px tabs | `data-size="md"` (default) | — |
| Static preview or server-rendered selection | `data-selected` / `.ss-tab--selected` (appearance only) | Details |

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-tabs` | Root hook for [tabs.js](reference/tabs.js); adds `role="tablist"`, `role="tab"` and `role="tabpanel"`. |
| `data-variant` / `ss-tabs--*` | `underline` (default), `segmented`, `pills` or `chips`. |
| `data-scroll` | Turns the tab row into a horizontal snap scroller (`overflow-x:auto`, `scroll-snap-type:x mandatory`); `chips` applies it without the attribute. |
| `data-size` / `ss-tabs--*` | `sm` (36px, grows to 44px on coarse pointers) or `md` (44px, the default); `small` and `medium` are aliases. |
| `ss-tabs-list` | Container of the tab buttons; receives `role="tablist"` and the `aria-label` that names the set. |
| `ss-tab` | One button per panel, with `id` and `aria-controls` pointing at its panel. A `chips` row made of links is a filter row, not a tab set — leave `data-tabs` off it. |
| `ss-tab-panel` | One `<section>` per tab, with `id` and `aria-labelledby` pointing back at the tab. |
| `aria-selected` | Set by the script; exactly one tab is selected. |
| `data-selected` / `ss-tab--selected` | Appearance-only, for static previews and server-rendered states. |
| `ss-tabs-scroll-hint` | Small muted line under a scroller telling the visitor the row moves sideways. |

## Variants, states and behavior

The four variants share one structure and one keyboard model. The reference shows each appearance,
the sizes, the snap scroller, selected, hover and focus-visible states, the keyboard map, and the
no-JavaScript fallback.

Manual activation is deliberate: `ArrowLeft`/`ArrowRight` and `Home`/`End` move focus only, and
`Enter`, `Space` or a click activates. That keeps a panel with a form or a long description from
being torn down while someone is still reading it. The inactive panel is hidden with the `hidden`
attribute, and the panel is focusable so `Tab` can enter it.

`chips` is the mobile category row: pill geometry, a subtle resting fill with a hairline edge, an
action-filled selection and a snap scroller. As links it is a filter row — real URLs, no `data-tabs`
hook, one chip marked as the current one; as buttons with `data-tabs` it is a tab set that swaps
panels in place. Either way selection writes real filter state into the URL, and it never changes
sorting or the result count. `data-scroll` gives any variant the same snap-scrolling
row for long labels, so a long tab keeps its own width instead of squashing its neighbours; the
browser scrolls the focused tab into view on its own.

Without JavaScript every panel stays visible and readable — the script is what hides the inactive
ones after it initialises. Two panels is the tested composition; a project that needs a third keeps
the first two ids stable and adds its own tab and panel pair. Keep exactly one live tab set per
reference page: more than one makes focus assertions ambiguous in automated checks and costs the
find-in-page argument twice.

## Accessibility

JavaScript supplies `role="tablist"`, `role="tab"`, `role="tabpanel"` and roving `tabindex`; the
`aria-controls`/`aria-labelledby` pair preserves the tab-to-panel relationship, and `aria-selected`
is the single source of selected state. Give the list an `aria-label` naming the set (“Product
information”), and never leave a tab without a panel. Focus-visible uses the shared 3px outline; the
selected tab is styled by paint and weight, not by color alone. When the list scrolls, the focused
tab is reachable by keyboard and the scroller itself is not a tab stop; a scroll hint is text, not a
control.

## Responsive and content rules

The tab list wraps by default instead of scrolling, so labels stay readable at 320px; add
`data-scroll` (or use `chips`) when the row is genuinely a long filter set. Keep labels to one or two
words. Panels keep `min-inline-size:0` and allow long tokens to wrap. Four short panels is the
practical ceiling on a product page — below about 60rem the same content is better as an accordion
composition. Vertical tab sets are not part of this reference: implementing one means adding Up/Down
keys and `aria-orientation="vertical"` together, not just rotating the list.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-tab-radius` | `--ss-radius-control` | Tab radius; `pills` and `chips` use the pill radius. |
| `--ss-tab-padding-x` | `--ss-control-padding-x` | Inline padding of every tab; `sm` narrows it. |
| `--ss-tabs-gap` | `--ss-component-tabs-gap` | Space between tabs; `sm` narrows it. |
| `--ss-tabs-size` | `--ss-control-height` | Tab box height; `sm` sets 36px and grows to 44px on coarse pointers. |
| `--ss-tab-accent` | `--ss-color-action` | Selected underline color in the underline variant. |
| `--ss-tab-color` | `--ss-color-text-muted` | Resting label color. |
| `--ss-tab-color-hover` | `--ss-color-text` | Hover label color. |
| `--ss-tab-background` | `transparent` | Resting fill; `chips` uses the subtle surface. |
| `--ss-tab-background-hover` | `transparent` | Hover fill; `segmented` and `chips` use a mix of the action color. |
| `--ss-tab-border-color` | `transparent` | Resting edge; `chips` uses a softened border color. |
| `--ss-tab-selected-background` | `transparent` | Selected fill; `pills` and `chips` use the action color. |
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
