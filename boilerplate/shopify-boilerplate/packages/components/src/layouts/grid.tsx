import { cva, type VariantProps } from "class-variance-authority";
import {
  createElement,
  forwardRef,
  type CSSProperties,
  type ElementType,
  type HTMLAttributes,
} from "react";
import { cn } from "../lib/cn";

const gridVariants = cva(
  "grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,var(--ui-grid-min)),1fr))]",
  {
    variants: {
      gap: {
        none: "gap-0",
        xs: "gap-1",
        sm: "gap-2",
        md: "gap-4",
        lg: "gap-6",
        xl: "gap-10",
      },
      columns: {
        auto: "",
        1: "grid-cols-1",
        2: "grid-cols-1 sm:grid-cols-2",
        3: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
        4: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4",
        6: "grid-cols-2 sm:grid-cols-3 lg:grid-cols-6",
        12: "grid-cols-4 sm:grid-cols-6 lg:grid-cols-12",
      },
    },
    defaultVariants: { gap: "lg", columns: "auto" },
  },
);

type GridPresetGap = NonNullable<VariantProps<typeof gridVariants>["gap"]>;
type GridColumns = NonNullable<VariantProps<typeof gridVariants>["columns"]>;
const GRID_GAPS = new Set<string>(["none", "xs", "sm", "md", "lg", "xl"]);

export type GridGap = GridPresetGap | (string & {});
export type GridColumnCount = GridColumns;

export interface GridProps extends HTMLAttributes<HTMLDivElement> {
  as?: ElementType;
  /** Content-driven minimum column width. Defaults to 16rem. */
  minColumn?: string;
  /** Fixed responsive column counts. `auto` uses `minColumn`. */
  columns?: GridColumnCount;
  gap?: GridGap;
}

/**
 * Content-driven grid. `min(100%, minColumn)` prevents a single column from
 * forcing horizontal overflow at 320px.
 */
export const Grid = forwardRef<HTMLElement, GridProps>(
  ({ className, as, minColumn = "16rem", columns = "auto", gap, style, children, ...props }, ref) => {
    const resolvedGap = gap ?? "lg";
    const isPreset = GRID_GAPS.has(resolvedGap);
    const resolvedStyle = {
      "--ui-grid-min": minColumn,
      ...(isPreset ? {} : { gap: resolvedGap }),
      ...style,
    } as CSSProperties;
    const Component = (as ?? "div") as ElementType;

    return createElement(
      Component,
      {
        ref,
        "data-slot": "grid",
        "data-columns": columns,
        "data-gap": isPreset ? resolvedGap : "custom",
        className: cn(
          gridVariants({
            gap: isPreset ? (resolvedGap as GridPresetGap) : "lg",
            columns,
          }),
          className,
        ),
        style: resolvedStyle,
        ...props,
      },
      children,
    );
  },
);
Grid.displayName = "Grid";

export { gridVariants };
