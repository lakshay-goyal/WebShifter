import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type HTMLAttributes, type ReactNode } from "react";
import { cn } from "../lib/cn";

const iconVariants = cva(
  "inline-flex shrink-0 items-center justify-center align-middle text-inherit [&>svg]:size-full [&>svg]:shrink-0 [&>svg]:stroke-2",
  {
    variants: {
      size: {
        xs: "size-3",
        sm: "size-4",
        md: "size-5",
        lg: "size-6",
        xl: "size-8",
      },
      emphasis: {
        inherit: "text-inherit",
        muted: "text-[var(--ui-muted-foreground)]",
        emphasis: "text-[var(--ui-primary)]",
        "on-action": "text-[var(--ui-primary-foreground)]",
      },
      tone: {
        info: "text-[var(--ui-info)]",
        success: "text-[var(--ui-success)]",
        warning: "text-[var(--ui-warning)]",
        danger: "text-[var(--ui-danger)]",
        sale: "text-[var(--ui-sale)]",
        rating: "text-[var(--ui-rating)]",
      },
    },
    defaultVariants: { size: "md", emphasis: "inherit" },
  },
);

export interface IconProps
  extends Omit<HTMLAttributes<HTMLSpanElement>, "children">,
    VariantProps<typeof iconVariants> {
  children: ReactNode;
  /**
   * When set the icon is the only indicator: it renders as `role="img"` with
   * this accessible name. Otherwise the icon is decorative.
   */
  label?: string;
}

export const Icon = forwardRef<HTMLSpanElement, IconProps>(
  ({ className, size, emphasis, tone, label, children, ...props }, ref) => (
    <span
      ref={ref}
      data-slot="icon"
      data-size={size ?? "md"}
      data-emphasis={emphasis ?? "inherit"}
      data-tone={tone}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn(iconVariants({ size, emphasis, tone }), className)}
      {...props}
    >
      {children}
    </span>
  ),
);
Icon.displayName = "Icon";

export { iconVariants };
