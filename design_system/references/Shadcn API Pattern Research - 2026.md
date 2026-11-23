---
title: shadcn/ui API Pattern Research - 2026
date: 2026-10-19
purpose: Reference API map of shadcn/ui, CVA, Radix state hooks and the shadcn token convention, to guide the framework-agnostic ss- variant model.
sources: ui.shadcn.com/docs (Introduction, Theming, Button), shadcn registry `new-york-v4` sources via raw.githubusercontent.com (read 2026-10-19), cva.style/docs/getting-started/variants, radix-ui.com/primitives/docs/guides/composition and /animation
---

# shadcn/ui API pattern research — 2026

shadcn now ships three primitive backends — Base UI (`/docs/components/base/*`, today's default), React Aria and Radix (`/docs/components/radix/*`). Vocabulary is shared across all three; the **Radix flavour** is the right model for a CSS-only system because it exposes state as `data-state`, `data-side`, `data-align`, `data-orientation`. Related: [Component Source Distribution](../registry/Component%20Source%20Distribution%20-%20Guide.md), [Version 0.3.0 release notes](../releases/Version%200.3.0%20-%20Release%20Notes.md).

## A. API inventory (Radix flavour, `new-york-v4`)

| Component | `variant` | `size` | Parts (`data-slot`) | Key attributes / defaults |
| --- | --- | --- | --- | --- |
| button | default, destructive, outline, secondary, ghost, link | default, xs, sm, lg, icon, icon-xs, icon-sm, icon-lg | button | `aria-invalid`; square icon sizes (size-9/8/6…); heights h-9/8/10/6 |
| badge | default, secondary, destructive, outline, ghost, link | — | badge | `aria-invalid`; render as span or `asChild` |
| card | none | none | card, -header, -title, -description, -action, -content, -footer | layout only |
| input / textarea | none | — | input, textarea | `aria-invalid` |
| select | none | default, sm (trigger) | select, -trigger, -value, -content, -item, -item-indicator, -label, -group, -separator, -scroll-buttons | `data-state=open/closed`, `data-side`, `data-placeholder`, `data-size`; trigger h-9, sm h-8 |
| checkbox | none | — | checkbox, checkbox-indicator | `data-state=checked/unchecked/indeterminate`, `disabled`; `aria-invalid` |
| radio-group | none | — | radio-group, -item, -indicator | `data-state=checked`, `data-orientation` |
| switch | none | default, sm | switch, switch-thumb | `data-state=checked/unchecked`, `data-size` |
| slider | none | — | slider, -track, -range, -thumb | `data-orientation`, `data-disabled`; thumb position via inline style |
| label | none | — | label | `data-disabled`; `for` + `aria-*` from Radix |
| field | orientation: vertical, horizontal, responsive | — | field, -set, -legend, -group, -label, -content, -description, -error, -separator, -separator-content | `data-invalid`, `data-disabled`, `orientation`; the practical replacement for `form` layout |
| form | none | — | form-item, -label, -control, -description, -message | `data-error` on label, `aria-invalid` + `aria-describedby` on control; needs react-hook-form |
| separator | none | — | separator | `data-orientation`; `decorative` → `role=separator` vs `aria-hidden` |
| avatar | none | default, sm, lg (badge/group) | avatar, -image, -fallback, -badge, -group, -group-count | `data-size`; image hides on error |
| skeleton | none | — | skeleton | pulse animation only |
| tabs | default, line (list) | — | tabs, -list, -trigger, -content | `data-state=active/inactive`, `data-orientation`, `data-variant` |
| accordion | none | — | accordion, -item, -trigger, -content | `data-state=open/closed`; single/multiple + collapsible props |
| dialog | none | — | dialog, -trigger, -portal, -overlay, -content, -header, -title, -description, -footer, -close | `data-state=open/closed`; modal, focus trap, Esc, scroll lock |
| sheet | side: top, right, bottom, left | — | sheet, -trigger, -portal, -overlay, -content, -header, -title, -description, -footer, -close | `data-state`; dialog-like with edge animation |
| drawer (vaul) | direction: top/right/bottom/left | — | drawer + content/header/footer/title/description | `data-vaul-drawer-direction`, `data-state`; snap points, drag |
| tooltip | none | — | tooltip, -trigger, -content, -provider | `data-state=delayed-open/instant-open/closed`, `data-side`, `data-align`; provider `delayDuration=0` |
| popover | none | — | popover, -trigger, -anchor, -content, -header, -title, -description | `data-state`, `data-side`, `data-align`; `sideOffset=4` |
| dropdown-menu | item: `variant=destructive` | — | dropdown-menu, -trigger, -portal, -content, -item, -checkbox-item, -radio-group, -radio-item, -label, -separator, -shortcut, -group, -sub, -sub-trigger, -sub-content | `data-state`, `data-side`, `data-inset`, `data-variant`, `data-disabled`; `sideOffset=4` |
| table | none | — | table, -container, -header, -body, -footer, -row, -head, -cell, -caption | `data-state=selected` on row |
| breadcrumb | none | — | breadcrumb, -list, -item, -link, -page, -separator, -ellipsis | `<nav aria-label>`, `aria-current=page`, separator `aria-hidden` |
| pagination | none | link uses button `icon` | pagination, -content, -item, -link, -ellipsis | `aria-current=page`, `aria-disabled`; ghost/outline buttonVariants |
| command (cmdk) | none | — | command, -input-wrapper, -input, -list, -empty, -group, -item, -separator, -shortcut | `data-selected=true`, `data-disabled=true` on filtered items |
| sonner / toast | none | — | toaster + `toast()` | sonner + next-themes; registry `toast.tsx` removed |
| carousel (embla) | orientation horizontal/vertical | — | carousel, -content, -item, -previous, -next | `aria-roledescription=carousel`, `role=region`; `setApi` external control |
| progress | none | — | progress, -indicator | `value`/`max`; indicator width inline |
| alert | default, destructive | — | alert, -title, -description | `role=alert` (overridable) |
| alert-dialog | none | media: default, sm | alert-dialog + overlay/content/header/title/description/media/footer/action/cancel/trigger | `data-state`; no light-dismiss, focus trapped |
| sidebar | sidebar, inset, floating | default, sm, lg | sidebar (28 parts incl. wrapper, container, inner, rail, inset, gap, group*, menu*) | `data-state=collapsed/open`, `data-collapsible=icon/offcanvas`, `data-variant`, `data-side` |

## B. Naming conventions

- **Variants:** `default` = filled primary action; `secondary` = lower-emphasis fill; `outline` = border, transparent fill; `ghost` = no chrome until hover; `destructive` = error/danger; `link` = text with hover underline. Menus add per-item `variant="destructive"`; badge and empty states reuse the same set; item adds `muted`.
- **Sizes:** `default`, `sm`, `lg` for controls (h-9/8/10 on buttons), `xs` only on button, and `icon`, `icon-xs`, `icon-sm`, `icon-lg` for square icon-only buttons; `sm` also appears on switch, select trigger, avatar and alert-dialog media. Size sits on the same element as variant, not a parent (except avatar-group).
- Naming is lowercase, single-token, hyphenated (`icon-sm`); icons shrink padding (`has-[>svg]:px-3`) and 2026 docs use `data-icon="inline-start|inline-end"` for spacing. The vault's `primary`/`danger` rename `default`/`destructive` — keep vault names, map on import.

## C. Expressing CVA in HTML + CSS

CVA's model: `cva(base, { variants, compoundVariants, defaultVariants })`; values may be strings, arrays or booleans; compound variants match one condition object across keys and accept array values (`{ intent: ["primary","secondary"], size: "medium" }`).

Recommended translation (already the vault house style — keep it):

1. **Canonical API = data attributes**, modifier classes as aliases in the same rule: `.ss-button[data-variant="primary"], .ss-button--primary { … }`. Attributes survive framework changes, keep variant and state in one selector grammar, match shadcn 1:1 for porting examples, and stay declarative in `*.component.json` for codegen.
2. **Variants only set hook variables; the base rule reads them** with chained fallbacks: `min-block-size: var(--ss-button-min-block-size, var(--ss-component-button-min-block-size))`. This is `defaultVariants`: no attribute still renders correctly, and a theme overrides one variable instead of a rule. Sizes are hooks in the same vocabulary — keep it fixed per component: height, padding-x/y, gap, radius, background, color, border-color, font-size.
3. **Compound variants → combination selectors.**
   - Value pairs and sets: `.ss-button[data-variant="outline"][data-size="sm"] { --ss-button-radius: …; }`, `:is([data-variant="outline"],[data-variant="ghost"])[data-size="sm"]`.
   - Content/shape conditions use `:has()`, mirroring shadcn's `has-[>svg]`: `.ss-button:has(> svg) { padding-inline: var(--ss-button-padding-x-icon, var(--ss-button-padding-x)); }`; icon-only square: `.ss-button:has(> svg:only-child), .ss-button[data-icon-only] { inline-size: var(--ss-button-min-block-size); padding-inline: 0; }` — `data-icon-only` is the escape hatch when codegen cannot guarantee DOM shape.
   - Record each rule in the contract's variant × size matrix and in metadata as `{ when: { variant, size, has }, sets: [variables] }`, so an agent enumerates legal combinations instead of guessing.
4. **Boolean variants** (`disabled`, `block`, `loading`) become attributes (`data-block`, `aria-busy`, `disabled`).
5. **State is native:** `:checked`, `:indeterminate`, `:disabled`, `:focus-visible`, `:user-invalid`, `[aria-expanded="true"]`, `[aria-current="page"]`, `[aria-busy="true"]`; mirror Radix vocabulary only where HTML has none (`data-state="open|closed"` on `<details>`, `data-side`/`data-align` on popovers). Document the attribute contract once; never duplicate `is-open` and `data-state`.

6. **Composition:** `asChild`/Slot has no vanilla equivalent — keep the block class element-agnostic (`<button>` and `<a>`, where `<a>` uses `aria-disabled`, not `disabled`). `data-slot` becomes part-scoped CSS (`.ss-card-title`), used as an attribute only where a consumer needs a hook.

## D. Mapping to vanilla HTML/CSS

- **Static set** — button, badge, avatar, skeleton, card, table, breadcrumb, pagination, alert, progress, separator, input, textarea, label: native elements + block classes (`<progress>`, `<hr role="separator">`, `<nav><ol>`). Keep variants, sizes and slots; drop Radix entirely.
- **checkbox / radio-group / switch:** native `<input>` + pseudo-element styling; switch = styled checkbox (`role="switch"` optional). Radix `data-state` becomes `:checked`/`:indeterminate`.
- **slider:** `<input type="range">`; JS only for dual-thumb.
- **select:** native `<select>` first; popover + `role=listbox` only for rich options. `data-placeholder` → `:has(option[value=""][selected])`.
- **field / form:** `<fieldset>`, `<legend>`, `<label for>`, `aria-describedby`, `aria-invalid`, native constraint validation; keep field orientation, drop react-hook-form wiring.
- **accordion / collapsible:** `<details><summary>` — behaviour and keyboard support free.
- **tabs:** ARIA tablist, panels always in HTML, JS for arrow keys; `<details>` fallback acceptable.
- **dialog / sheet / drawer / alert-dialog:** `<dialog>` + `showModal()` for native focus trap, Esc and backdrop; sheet = dialog + side class; alert-dialog = dialog with cancel prevented. Keep `data-state` for enter/exit animation.
- **tooltip:** CSS-only `[data-tooltip]` on hover/focus-visible, or popover API + anchor positioning; text-only content.
- **popover / dropdown-menu / command:** `popover` attribute + anchor positioning; JS for arrow-key/roving focus; palette = `<dialog>` + filtered `<ul role=listbox>`. Keep `data-state`, `data-side`, `data-align`.
- **sonner / toast:** live region (`role="status"`/`alert`) + JS queue; keep success/error/info variants, drop the library.
- **carousel:** CSS scroll-snap + arrow buttons; JS only for autoplay/drag.

## Token convention (shadcn → vault)

`:root` + `.dark` hold semantic pairs: `--background/--foreground`, `--card`, `--popover`, `--primary`, `--secondary`, `--muted`, `--accent`, `--destructive`, `--border`, `--input`, `--ring`, `--chart-1…5`, `--sidebar*`; values are `oklch(L C H)` (e.g. `--primary: oklch(0.205 0 0)`). `--radius: 0.625rem` derives `--radius-sm…4xl` via `calc(var(--radius) * 0.6…2.6)`; Tailwind v4 exposes tokens with `@theme inline { --color-*: var(--*) }`, and new tokens are a `:root`/`.dark` pair plus an `@theme inline` mapping. The vault's `--ss-color-*` roles map almost 1:1 (`--primary→--ss-color-action`, `--destructive→--ss-color-danger`, `--ring→--ss-color-focus`, `--radius→--ss-radius-control`), so client themes can use either vocabulary.
