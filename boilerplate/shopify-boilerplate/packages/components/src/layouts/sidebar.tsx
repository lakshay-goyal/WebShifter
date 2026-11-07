import { cva, type VariantProps } from "class-variance-authority";
import {
  createElement,
  createContext,
  forwardRef,
  useContext,
  type CSSProperties,
  type ElementType,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { cn } from "../lib/cn";

const sidebarVariants = cva("grid min-w-0 items-start", {
  variants: {
    gap: {
      none: "gap-0",
      xs: "gap-1",
      sm: "gap-2",
      md: "gap-4",
      lg: "gap-6",
      xl: "gap-10",
    },
    side: {
      start: "",
      end: "",
    },
    collapse: {
      md: "grid-cols-1",
      lg: "grid-cols-1",
    },
  },
  defaultVariants: { gap: "lg", collapse: "md" },
  compoundVariants: [
    {
      side: "start",
      collapse: "md",
      class:
        "md:grid-cols-[var(--ui-sidebar-basis)_minmax(0,1fr)]",
    },
    {
      side: "end",
      collapse: "md",
      class:
        "md:grid-cols-[minmax(0,1fr)_var(--ui-sidebar-basis)]",
    },
    {
      side: "start",
      collapse: "lg",
      class:
        "lg:grid-cols-[var(--ui-sidebar-basis)_minmax(0,1fr)]",
    },
    {
      side: "end",
      collapse: "lg",
      class:
        "lg:grid-cols-[minmax(0,1fr)_var(--ui-sidebar-basis)]",
    },
  ],
});

type SidebarPresetGap = NonNullable<VariantProps<typeof sidebarVariants>["gap"]>;
const SIDEBAR_GAPS = new Set<string>(["none", "xs", "sm", "md", "lg", "xl"]);

export type SidebarGap = SidebarPresetGap | (string & {});
export type SidebarSide = "start" | "end";
export type SidebarCollapse = "md" | "lg";

type SidebarContextValue = {
  side: SidebarSide;
  collapse: SidebarCollapse;
};

const SidebarContext = createContext<SidebarContextValue>({
  side: "end",
  collapse: "md",
});

export interface SidebarProps extends HTMLAttributes<HTMLDivElement> {
  as?: ElementType;
  side?: SidebarSide;
  /** Sidebar column width, any CSS length. Defaults to `--ui-sidebar-basis`. */
  basis?: string;
  gap?: SidebarGap;
  /** Breakpoint at which the two columns appear. Below it, content stacks. */
  collapse?: SidebarCollapse;
}

/**
 * Secondary content beside a primary region. Source order stays
 * primary-then-aside, so narrow screens and screen readers meet the task
 * content before the aside.
 */
export const Sidebar = forwardRef<HTMLElement, SidebarProps>(
  (
    {
      className,
      as,
      side = "end",
      basis,
      gap,
      collapse = "md",
      style,
      children,
      ...props
    },
    ref,
  ) => {
    const resolvedGap = gap ?? "lg";
    const isPreset = SIDEBAR_GAPS.has(resolvedGap);
    const resolvedStyle = {
      ...(basis ? { "--ui-sidebar-basis": basis } : {}),
      ...(isPreset ? {} : { gap: resolvedGap }),
      ...style,
    } as CSSProperties;
    const Component = (as ?? "div") as ElementType;

    return (
      <SidebarContext.Provider value={{ side, collapse }}>
        {createElement(
          Component,
          {
            ref,
            "data-slot": "sidebar-layout",
            "data-side": side,
            "data-collapse": collapse,
            className: cn(
              sidebarVariants({
                gap: isPreset ? (resolvedGap as SidebarPresetGap) : "lg",
                side,
                collapse,
              }),
              className,
            ),
            style: resolvedStyle,
            ...props,
          },
          children,
        )}
      </SidebarContext.Provider>
    );
  },
);
Sidebar.displayName = "Sidebar";

function placementClasses(
  slot: "primary" | "aside",
  side: SidebarSide,
  collapse: SidebarCollapse,
): string {
  const prefix = collapse === "lg" ? "lg" : "md";
  if (side === "start") {
    return slot === "primary"
      ? `${prefix}:col-start-2 ${prefix}:row-start-1`
      : `${prefix}:col-start-1 ${prefix}:row-start-1`;
  }
  return slot === "primary"
    ? `${prefix}:col-start-1 ${prefix}:row-start-1`
    : `${prefix}:col-start-2 ${prefix}:row-start-1`;
}

export interface SidebarRegionProps extends HTMLAttributes<HTMLDivElement> {
  as?: ElementType;
  children?: ReactNode;
}

export const SidebarPrimary = forwardRef<HTMLElement, SidebarRegionProps>(
  ({ className, as, children, ...props }, ref) => {
    const { side, collapse } = useContext(SidebarContext);
    const Component = (as ?? "div") as ElementType;
    return createElement(
      Component,
      {
        ref,
        "data-slot": "sidebar-primary",
        className: cn(
          "min-w-0",
          placementClasses("primary", side, collapse),
          className,
        ),
        ...props,
      },
      children,
    );
  },
);
SidebarPrimary.displayName = "SidebarPrimary";

export const SidebarAside = forwardRef<HTMLElement, SidebarRegionProps>(
  ({ className, as, children, ...props }, ref) => {
    const { side, collapse } = useContext(SidebarContext);
    const Component = (as ?? "aside") as ElementType;
    return createElement(
      Component,
      {
        ref,
        "data-slot": "sidebar-aside",
        className: cn(
          "min-w-0",
          placementClasses("aside", side, collapse),
          className,
        ),
        ...props,
      },
      children,
    );
  },
);
SidebarAside.displayName = "SidebarAside";

export { sidebarVariants };
