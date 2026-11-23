import { cva, type VariantProps } from "class-variance-authority";
import {
  createElement,
  forwardRef,
  type CSSProperties,
  type ElementType,
  type HTMLAttributes,
} from "react";
import { cn } from "../lib/cn";

const clusterVariants = cva("flex min-w-0 flex-row", {
  variants: {
    gap: {
      none: "gap-0",
      xs: "gap-1",
      sm: "gap-2",
      md: "gap-3",
      lg: "gap-5",
      xl: "gap-8",
    },
    align: {
      start: "items-start",
      center: "items-center",
      end: "items-end",
      baseline: "items-baseline",
      stretch: "items-stretch",
    },
    justify: {
      start: "justify-start",
      center: "justify-center",
      end: "justify-end",
      between: "justify-between",
    },
    wrap: {
      true: "flex-wrap",
      false: "flex-nowrap",
    },
  },
  defaultVariants: {
    gap: "md",
    align: "center",
    justify: "start",
    wrap: true,
  },
});

type ClusterPresetGap = NonNullable<VariantProps<typeof clusterVariants>["gap"]>;
const CLUSTER_GAPS = new Set<string>(["none", "xs", "sm", "md", "lg", "xl"]);

export type ClusterGap = ClusterPresetGap | (string & {});
export type ClusterAlign = NonNullable<VariantProps<typeof clusterVariants>["align"]>;
export type ClusterJustify = NonNullable<VariantProps<typeof clusterVariants>["justify"]>;

export interface ClusterProps extends HTMLAttributes<HTMLDivElement> {
  as?: ElementType;
  /** Named rhythm or any valid CSS length. */
  gap?: ClusterGap;
  align?: ClusterAlign;
  justify?: ClusterJustify;
  /** Wrapping is the default contract; opt out only for deliberate rows. */
  wrap?: boolean;
}

/** A wrapping row of related items such as badges, actions or filter chips. */
export const Cluster = forwardRef<HTMLElement, ClusterProps>(
  ({ className, as, gap, align, justify, wrap = true, style, children, ...props }, ref) => {
    const resolved = gap ?? "md";
    const isPreset = CLUSTER_GAPS.has(resolved);
    const resolvedStyle: CSSProperties = isPreset
      ? (style ?? {})
      : { columnGap: resolved, rowGap: resolved, ...style };
    const Component = (as ?? "div") as ElementType;

    return createElement(
      Component,
      {
        ref,
        "data-slot": "cluster",
        "data-gap": isPreset ? resolved : "custom",
        "data-align": align ?? "center",
        "data-justify": justify ?? "start",
        className: cn(
          clusterVariants({
            gap: isPreset ? (resolved as ClusterPresetGap) : "md",
            align,
            justify,
            wrap,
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
Cluster.displayName = "Cluster";

export { clusterVariants };
