import { cva, type VariantProps } from "class-variance-authority";
import {
  createElement,
  forwardRef,
  type CSSProperties,
  type ElementType,
  type HTMLAttributes,
} from "react";
import { cn } from "../lib/cn";

const containerVariants = cva("mx-auto w-full min-w-0", {
  variants: {
    max: {
      prose: "max-w-[65ch]",
      content: "max-w-[48rem]",
      wide: "max-w-[var(--ui-container-max)]",
      full: "max-w-none",
    },
    gutter: {
      none: "px-0",
      sm: "px-3 sm:px-4",
      md: "px-4 sm:px-6 lg:px-8",
      lg: "px-4 sm:px-8 lg:px-12",
    },
  },
  defaultVariants: { max: "content", gutter: "md" },
});

type ContainerPresetMax = NonNullable<VariantProps<typeof containerVariants>["max"]>;

const CONTAINER_MAX_PRESETS = new Set<string>(["prose", "content", "wide", "full"]);

/**
 * Named presets plus any valid CSS length. A raw length is applied as an
 * inline `max-width` because Tailwind cannot compile runtime class names.
 */
export type ContainerMax = ContainerPresetMax | (string & {});
export type ContainerGutter = NonNullable<
  VariantProps<typeof containerVariants>["gutter"]
>;

export interface ContainerProps extends HTMLAttributes<HTMLDivElement> {
  /** Element rendered as the wrapper. Defaults to `div`. */
  as?: ElementType;
  /** Named width preset or an arbitrary CSS length. */
  max?: ContainerMax;
  gutter?: ContainerGutter;
}

export const Container = forwardRef<HTMLElement, ContainerProps>(
  ({ className, as, max, gutter, style, children, ...props }, ref) => {
    const resolvedMax = max ?? "content";
    const isPreset = CONTAINER_MAX_PRESETS.has(resolvedMax);
    const presetMax: ContainerPresetMax = isPreset
      ? (resolvedMax as ContainerPresetMax)
      : "full";
    // A raw length wins over the neutral preset class through the inline style.
    const resolvedStyle: CSSProperties = isPreset
      ? (style ?? {})
      : { maxWidth: resolvedMax, ...style };
    const Component = (as ?? "div") as ElementType;

    return createElement(
      Component,
      {
        ref,
        "data-slot": "container",
        "data-max": isPreset ? resolvedMax : "custom",
        "data-gutter": gutter ?? "md",
        className: cn(containerVariants({ max: presetMax, gutter }), className),
        style: resolvedStyle,
        ...props,
      },
      children,
    );
  },
);
Container.displayName = "Container";

export { containerVariants };
