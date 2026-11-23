import { cva, type VariantProps } from "class-variance-authority";
import {
  createElement,
  forwardRef,
  type ElementType,
  type HTMLAttributes,
} from "react";
import { cn } from "../lib/cn";

const cardVariants = cva(
  "relative min-w-0 break-words text-[var(--ui-card-foreground)] [overflow-wrap:anywhere]",
  {
    variants: {
      variant: {
        bordered:
          "border border-[var(--ui-border)] bg-[var(--ui-card)] shadow-[var(--ui-shadow-sm)]",
        soft: "border border-transparent bg-[var(--ui-muted)]",
        raised:
          "border border-transparent bg-[var(--ui-card)] shadow-[var(--ui-shadow-md)]",
        plain: "border border-transparent bg-transparent",
      },
      padding: {
        none: "p-0",
        sm: "p-3",
        md: "p-4",
        lg: "p-6",
      },
      interactive: {
        true: "transition-[border-color,box-shadow] duration-[var(--ui-duration)] hover:border-[var(--ui-border-strong)] focus-within:border-[var(--ui-border-strong)] hover:shadow-[var(--ui-shadow-md)] focus-within:shadow-[var(--ui-shadow-md)]",
        false: "",
      },
      state: {
        selected:
          "border-[var(--ui-primary)] ring-2 ring-[var(--ui-ring)] ring-offset-0",
        none: "",
      },
    },
    defaultVariants: { variant: "bordered", padding: "md", interactive: false, state: "none" },
  },
);

export interface CardProps
  extends HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof cardVariants> {}

export const Card = forwardRef<HTMLDivElement, CardProps>(
  ({ className, variant, padding, interactive, state, ...props }, ref) => {
    const resolvedPadding = padding ?? (variant === "plain" ? "none" : "md");

    return (
      <div
        ref={ref}
        data-slot="card"
        data-variant={variant ?? "bordered"}
        data-padding={resolvedPadding}
        data-interactive={interactive ? "true" : undefined}
        data-state={state === "selected" ? "selected" : undefined}
        className={cn(
          "rounded-[var(--ui-radius-card)]",
          cardVariants({ variant, padding: resolvedPadding, interactive, state }),
          className,
        )}
        {...props}
      />
    );
  },
);
Card.displayName = "Card";

export interface CardHeaderProps extends HTMLAttributes<HTMLDivElement> {}

export const CardHeader = forwardRef<HTMLDivElement, CardHeaderProps>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      data-slot="card-header"
      className={cn("flex min-w-0 flex-col gap-1.5", className)}
      {...props}
    />
  ),
);
CardHeader.displayName = "CardHeader";

export interface CardTitleProps extends HTMLAttributes<HTMLHeadingElement> {
  as?: "h1" | "h2" | "h3" | "h4" | "h5" | "h6" | "p" | "div";
}

export const CardTitle = forwardRef<HTMLHeadingElement, CardTitleProps>(
  ({ className, as = "h3", children, ...props }, ref) => {
    const Component = as as ElementType;
    return createElement(
      Component,
      {
        ref,
        "data-slot": "card-title",
        className: cn(
          "text-[var(--ui-font-size-lg)] font-semibold leading-tight text-[var(--ui-card-foreground)]",
          className,
        ),
        ...props,
      },
      children,
    );
  },
);
CardTitle.displayName = "CardTitle";

export interface CardDescriptionProps extends HTMLAttributes<HTMLParagraphElement> {}

export const CardDescription = forwardRef<HTMLParagraphElement, CardDescriptionProps>(
  ({ className, ...props }, ref) => (
    <p
      ref={ref}
      data-slot="card-description"
      className={cn(
        "m-0 text-[var(--ui-font-size-sm)] leading-relaxed text-[var(--ui-muted-foreground)]",
        className,
      )}
      {...props}
    />
  ),
);
CardDescription.displayName = "CardDescription";

export interface CardContentProps extends HTMLAttributes<HTMLDivElement> {}

export const CardContent = forwardRef<HTMLDivElement, CardContentProps>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      data-slot="card-content"
      className={cn(
        "min-w-0 text-[var(--ui-font-size-sm)] leading-relaxed [&>*+*]:mt-3",
        className,
      )}
      {...props}
    />
  ),
);
CardContent.displayName = "CardContent";

export interface CardFooterProps extends HTMLAttributes<HTMLDivElement> {}

export const CardFooter = forwardRef<HTMLDivElement, CardFooterProps>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      data-slot="card-footer"
      className={cn(
        "mt-4 flex flex-wrap items-center gap-3 border-t border-[var(--ui-border)] pt-4",
        className,
      )}
      {...props}
    />
  ),
);
CardFooter.displayName = "CardFooter";

export interface CardMediaProps extends HTMLAttributes<HTMLDivElement> {
  ratio?: "video" | "square" | "product" | "wide";
}

export const CardMedia = forwardRef<HTMLDivElement, CardMediaProps>(
  ({ className, ratio = "video", ...props }, ref) => (
    <div
      ref={ref}
      data-slot="card-media"
      data-ratio={ratio}
      className={cn(
        "relative overflow-hidden rounded-[var(--ui-radius-md)] bg-[var(--ui-muted)]",
        ratio === "square" && "aspect-square",
        ratio === "product" && "aspect-[4/5]",
        ratio === "wide" && "aspect-[16/9]",
        ratio === "video" && "aspect-video",
        "[&_img]:size-full [&_img]:object-cover",
        className,
      )}
      {...props}
    />
  ),
);
CardMedia.displayName = "CardMedia";

export interface CardActionsProps extends HTMLAttributes<HTMLDivElement> {}

export const CardActions = forwardRef<HTMLDivElement, CardActionsProps>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      data-slot="card-actions"
      className={cn("flex flex-wrap items-center gap-2", className)}
      {...props}
    />
  ),
);
CardActions.displayName = "CardActions";

export { cardVariants };
