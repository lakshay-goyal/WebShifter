---
id: button
title: Button
type: component
status: reference
version: 0.5.0
tags: [design-system, actions]
---
# Button

Trigger one clearly named action.

[Category index](../Actions%20-%20Component%20Library.md) · [Runnable HTML](reference/button-reference.html) · [CSS](reference/button.css) · [Metadata](button.component.json)

[Shared reference and adoption requirements](../../../guides/Universal%20Component%20Contract%20-%20Guide.md)

## Choose this component

**Use:** submitting forms, adding to cart, applying filters, opening dialogs, confirming a step.

**Avoid:** navigation with a real destination; style an anchor with the same class instead of scripting a button.

| Need | Variant | Typical commerce copy |
| --- | --- | --- |
| Complete the main purchase or save action | `primary` (default) | Add to cart, Place order |
| Support the main action without competing | `secondary` | Save for later, Edit |
| Brand-tinted tile action in cards and rows | `soft` | View all offers, Track order |
| Alternative decision (compare, choose another option) | `outline` | Compare products |
| Quiet product tool (size guide, share, wishlist) | `ghost` | View size guide |
| Inline tertiary link action inside text | `link` | View full details |
| Accelerated one-step checkout beside *Add to cart* | `express` | Buy it now |
| Deal and campaign call to action | `sale` | Get this deal, Shop the sale |
| Destructive action with explicit copy | `danger` | Remove item, Cancel order |

`data-variant="default"` is an alias of `primary` and `destructive` an alias of `danger` for teams arriving from other libraries. Sizes are `xs`, `sm`, `md` (default 44px), `lg` and `xl`; `small`, `medium` and `large` remain accepted aliases. `data-shape="pill|square"` changes the corner radius only.

## Anatomy and inputs

| Input / slot | Contract / default |
| --- | --- |
| `data-variant` / `ss-button--*` | One of the nine appearances above; default is `primary`. |
| `data-size` / `ss-button--*` | `xs` 32px, `sm` 40px (44px on touch), `md` 44px default, `lg` 52px, `xl` 60px. |
| `data-shape` | `pill` or `square`; otherwise the theme control radius. |
| `data-block` | Full-width modifier for named compositions such as a cart drawer. |
| `data-icon="inline-start\|inline-end"` | Tightens the matching padding when the icon sits on one side only. |
| `data-icon-only` / `ss-button--icon` | Square padding; requires `aria-label`. Prefer the icon button component. |
| label | Required action verb; text may wrap. |
| icon slots | Decorative inline SVG with `aria-hidden="true"` before or after the label. |
| `.ss-button-spinner` | Decorative spinner shown while `aria-busy="true"` or `data-loading`; the label stays visible. |
| `disabled` / `aria-disabled="true"` | Native disabled for buttons; `aria-disabled` for action-style anchors. |
| `aria-busy="true"` | While the application waits for an authoritative response. |

`.ss-button-group` arranges related actions in a row; `data-direction="stack"` (`.ss-button-group--stack`) makes a vertical column and `data-attached` fuses a segmented row.

## Variants, states and behavior

Every variant shares hover, focus-visible, active, disabled, aria-disabled, busy and loading states. Hover changes paint only — never size or position — and the active state nudges the button by 1px for tactile feedback. Sizes and shapes compose freely with variants.

Add-to-cart may show a transient success state: the adapter sets `data-state="success"`, reveals an optional `.ss-button-success` mark (check icon plus short confirmation) and hides `.ss-button-label`, then reverts after the authoritative response. Failure must revert immediately and surface the error separately.

Variant hooks follow one pattern: the variant rule sets `--ss-button-background`, `--ss-button-color`, their hover companions and optionally border, weight or shadow; the base rule reads them with theme-token fallbacks. A project can override any variant by re-declaring the hook (for example on a scoped wrapper) without editing the component CSS.

Enter/Space activates through native button behavior. Busy preserves the label and width; the application prevents duplicate submissions and clears busy on success or failure. Express checkout buttons skip the cart on the platform that supports them — say so in the label or adjacent copy. Sale CTAs must match a real running promotion.

## Accessibility

Use a native `<button>` with `type="button"` unless the control submits a real form. Icon-only actions belong to the icon button component; the `data-icon-only` fallback requires an `aria-label`. Disabled controls leave the keyboard tab order; put an explanation nearby. Busy is not proof of success: announce the authoritative result separately. Focus-visible uses the shared 3px outline from the foundation.

## Responsive and content rules

Allow label wrapping for translations and long prices; `overflow-wrap:anywhere` prevents 320px overflow. Use `data-block` only inside a named composition. Keep one filled primary action per task region; a sticky mobile bar repeats the same primary, never a second competing action. Keep touch targets ≥44px on coarse pointers — `sm` and `xs` grow automatically there.

## Customize

| Variable | Default | Effect |
| --- | --- | --- |
| `--ss-button-radius` | `--ss-radius-control` | Corner radius of every variant. |
| `--ss-button-background` / `--ss-button-background-hover` | variant paint | Fill and hover fill. |
| `--ss-button-color` / `--ss-button-color-hover` | variant ink | Label color and hover ink. |
| `--ss-button-border-color` / `--ss-button-border-width` | `transparent` / `--ss-border-thin` | Border used by outline and secondary; `-border-color-hover` for its hover paint. |
| `--ss-button-padding-x` / `--ss-button-padding-y` | `--ss-control-padding-x/y` | Inline and block padding. |
| `--ss-button-min-block-size` | per size | Control height. |
| `--ss-button-gap` | `--ss-component-button-gap` | Space between icon and label. |
| `--ss-button-font-size` / `--ss-button-font-weight` | inherit / token | Label typography. |
| `--ss-button-icon-size` | `1.25em` | Decorative icon size. |
| `--ss-button-shadow` / `--ss-button-shadow-hover` | `none` | Optional elevation. |

## Dependencies and adoption

Shared tokens and base styles only; no JavaScript. The platform adapter owns submit handling, pending/duplicate submission, server errors and the authoritative cart state.

[Figma design](https://www.figma.com/design/AExtmMlUIINMerzAK8300z?node-id=8-652)
