# `@agency/components` build contract

This package is the React implementation of the agency design system. It is
consumed by the storefront, admin and any future Shopify surface that renders
React. Read this file before adding a component.

## Non-negotiable rules

1. **No new runtime dependencies.** Use `class-variance-authority`, `clsx`,
   `tailwind-merge` and React only. Icons come from `src/icons.tsx`.
2. **Web-API only.** No Node built-ins, no `window`/`document` at module scope.
   Browser APIs are only touched inside effects or event handlers so Hydrogen
   can server-render the component.
3. **Every component is themeable.** Never hard-code a colour, radius, font or
   shadow. Use `var(--ui-*)` tokens (see `styles.css`). Tailwind classes are
   static strings inside `cva` recipes; never interpolate class fragments.
4. **shadcn-style API.** `cva` variants + `cn()` merge + `className` passthrough
   + `forwardRef` + `data-slot` attributes + compound subcomponents.
5. **Accessible by default.** Native element first (`button`, `a`, `input`,
   `select`, `details`, `dialog`). Visible focus ring, labels, `aria-*` state,
   keyboard support and reduced-motion respect are required.
6. **Controlled and uncontrolled.** Interactive state uses
   `useControllableState` from `../lib/use-controllable-state`.
7. **No page-specific copy or business logic.** Props/slots carry content.
   Components never fetch, never mutate carts and never invent commerce state.
8. **Only edit files you own.** Do not edit `src/index.ts`, `src/styles.css`,
   `src/lib/*`, `src/icons.tsx`, `package.json` or another group's directory.

## File layout

```
src/<group>/<component>.tsx
src/<group>/index.ts        // export your group only
```

Each group barrel re-exports its components and public prop types. The root
barrel is assembled by the integrator.

## Component template

```tsx
import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "../lib/cn";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-normal rounded-[var(--ui-radius-button)] text-sm font-medium transition-colors ui-focus-ring disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary:
          "bg-[var(--ui-primary)] text-[var(--ui-primary-foreground)] hover:bg-[var(--ui-primary-hover)]",
      },
      size: {
        md: "min-h-11 px-4 py-2.5",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      data-slot="button"
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  ),
);
Button.displayName = "Button";

export { buttonVariants };
```

## Styling vocabulary

Use arbitrary values backed by tokens rather than inventing a second palette:

| Concern | Class shape |
| --- | --- |
| Surface | `bg-[var(--ui-card)] text-[var(--ui-card-foreground)]` |
| Muted | `bg-[var(--ui-muted)] text-[var(--ui-muted-foreground)]` |
| Border | `border border-[var(--ui-border)]` |
| Brand | `bg-[var(--ui-primary)] text-[var(--ui-primary-foreground)]` |
| Status | `bg-[var(--ui-success-subtle)] text-[var(--ui-success)]` |
| Radius | `rounded-[var(--ui-radius-card)]` |
| Focus | `ui-focus-ring` (shared helper) |
| Elevation | `shadow-[var(--ui-shadow-md)]` |
| Motion | `transition-colors` / `ui-animate-in` |

Status paints available: `success`, `warning`, `danger`, `info`, `sale`,
`rating`, each with `-subtle` and `-foreground` variants.

Sizing: use `--ui-control-height-{xs,sm,md,lg,xl}` and Tailwind spacing.
Target ≥44px touch targets for primary controls.

## Shared conventions

- `data-slot="<component>"` on the root and each subpart.
- `data-variant`, `data-size`, `data-state`, `data-tone` mirror visual state for
  CSS hooks and tests.
- `aria-busy` for pending; `aria-invalid` for validation; `aria-disabled` for
  action-style links.
- Use `React.useId()` for generated ids; allow `id` override.
- Compound exports follow shadcn naming: `Card`, `CardHeader`, `CardTitle`,
  `CardContent`, `CardFooter`.
- Export prop interfaces for every public component.
- Prefer `ReactNode` slots (`icon`, `actions`, `media`, `footer`) over boolean
  soup, while keeping variant props as enums.
- Comments only for non-obvious accessibility or state logic.

## Design-system source of truth

The source docs and metadata live at
`/Users/lakshay/Desktop/agency/design_system/components/**` and
`.../layouts/**`, `.../patterns/**`. The `*.component.json` file lists the
canonical variant/size/tone values. Preserve those names. `default` aliases and
legacy aliases may be accepted as extra values when cheap.

Variant inventories are pasted in each subagent brief. When a design-system
variant has a purely visual difference, implement it as a `cva` variant. When
it changes semantics (e.g. `state="unavailable"`), implement it as a prop that
updates `data-state` and ARIA, not as a class-only variant.

## Verification

From `packages/components`:

```bash
bun run typecheck
```

TypeScript must pass with no `any` escapes and no unused imports. If a component
needs a browser-only API, isolate it in an effect and keep the SSR branch inert.
