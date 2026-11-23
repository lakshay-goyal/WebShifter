import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type HTMLAttributes, type ReactNode, type Ref } from "react";
import { cn } from "../lib/cn";

const dividerVariants = cva("shrink-0 border-[var(--ui-border)]", {
  variants: {
    variant: {
      solid: "border-solid",
      dashed: "border-dashed",
      dotted: "border-dotted",
    },
    orientation: {
      horizontal: "w-full border-x-0 border-b-0 border-t",
      vertical: "h-auto min-h-6 self-stretch border-y-0 border-r-0 border-l",
    },
    spacing: {
      sm: "",
      md: "",
      lg: "",
    },
  },
  compoundVariants: [
    { orientation: "horizontal", spacing: "sm", class: "my-3" },
    { orientation: "horizontal", spacing: "md", class: "my-6" },
    { orientation: "horizontal", spacing: "lg", class: "my-10" },
    { orientation: "vertical", spacing: "sm", class: "mx-3" },
    { orientation: "vertical", spacing: "md", class: "mx-6" },
    { orientation: "vertical", spacing: "lg", class: "mx-10" },
  ],
  defaultVariants: { variant: "solid", orientation: "horizontal", spacing: "md" },
});

export interface DividerProps
  extends Omit<HTMLAttributes<HTMLElement>, "children">,
    VariantProps<typeof dividerVariants> {
  /** Optional wording split by the rule. Horizontal rules only. */
  label?: ReactNode;
}

export const Divider = forwardRef<HTMLElement, DividerProps>(
  ({ className, variant, orientation, spacing, label, ...props }, ref) => {
    const isVertical = orientation === "vertical";
    const hasLabel = label !== undefined && label !== null && !isVertical;
    const lineClass = cn(
      "h-px flex-1 border-t",
      variant === "dashed" && "border-dashed",
      variant === "dotted" && "border-dotted",
      variant === "solid" && "border-solid",
      "border-[var(--ui-border)]",
    );

    if (hasLabel) {
      return (
        <div
          ref={ref as unknown as Ref<HTMLDivElement>}
          data-slot="divider"
          data-variant={variant ?? "solid"}
          data-orientation="horizontal"
          data-spacing={spacing ?? "md"}
          className={cn(
            dividerVariants({ variant, orientation: "horizontal", spacing }),
            "flex items-center gap-3 border-0",
            className,
          )}
          {...props}
        >
          <span aria-hidden="true" className={lineClass} />
          <span
            data-slot="divider-label"
            className="whitespace-nowrap text-[var(--ui-font-size-xs)] text-[var(--ui-muted-foreground)]"
          >
            {label}
          </span>
          <span aria-hidden="true" className={lineClass} />
        </div>
      );
    }

    return (
      <hr
        ref={ref as unknown as Ref<HTMLHRElement>}
        data-slot="divider"
        data-variant={variant ?? "solid"}
        data-orientation={orientation ?? "horizontal"}
        data-spacing={spacing ?? "md"}
        className={cn(dividerVariants({ variant, orientation, spacing }), className)}
        {...props}
      />
    );
  },
);
Divider.displayName = "Divider";

export { dividerVariants };
