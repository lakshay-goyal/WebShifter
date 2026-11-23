import { cva, type VariantProps } from "class-variance-authority";
import {
  createElement,
  forwardRef,
  type CSSProperties,
  type ElementType,
  type HTMLAttributes,
} from "react";
import { cn } from "../lib/cn";

const stackVariants = cva("flex min-w-0 flex-col", {
  variants: {
    gap: {
      none: "gap-0",
      xs: "gap-1",
      sm: "gap-2",
      md: "gap-4",
      lg: "gap-6",
      xl: "gap-10",
    },
    align: {
      start: "items-start",
      center: "items-center",
      end: "items-end",
      stretch: "items-stretch",
    },
  },
  defaultVariants: { gap: "md", align: "stretch" },
});

type StackPresetGap = NonNullable<VariantProps<typeof stackVariants>["gap"]>;
const STACK_GAPS = new Set<string>(["none", "xs", "sm", "md", "lg", "xl"]);

export type StackGap = StackPresetGap | (string & {});
export type StackAlign = NonNullable<VariantProps<typeof stackVariants>["align"]>;

export interface StackProps extends HTMLAttributes<HTMLDivElement> {
  as?: ElementType;
  /** Named rhythm or any valid CSS length. */
  gap?: StackGap;
  align?: StackAlign;
}

/**
 * Vertical reading order with a controlled gap. Custom lengths are applied
 * inline because Tailwind cannot compile runtime class names.
 */
export const Stack = forwardRef<HTMLElement, StackProps>(
  ({ className, as, gap, align, style, children, ...props }, ref) => {
    const resolved = gap ?? "md";
    const isPreset = STACK_GAPS.has(resolved);
    const resolvedStyle: CSSProperties = isPreset
      ? (style ?? {})
      : { gap: resolved, ...style };
    const Component = (as ?? "div") as ElementType;

    return createElement(
      Component,
      {
        ref,
        "data-slot": "stack",
        "data-gap": isPreset ? resolved : "custom",
        "data-align": align ?? "stretch",
        className: cn(
          stackVariants({
            gap: isPreset ? (resolved as StackPresetGap) : "md",
            align,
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
Stack.displayName = "Stack";

export { stackVariants };
