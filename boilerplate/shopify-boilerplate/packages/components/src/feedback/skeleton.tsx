import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type HTMLAttributes, type ReactNode } from "react";
import { cn } from "../lib/cn";

const skeletonVariants = cva("w-full min-w-0", {
  variants: {
    variant: {
      text: "",
      product: "space-y-3",
      row: "flex items-center gap-3",
      detail: "space-y-3",
      media: "",
    },
  },
  defaultVariants: { variant: "text" },
});

const skeletonWidthVariants = cva("", {
  variants: {
    width: {
      full: "w-full",
      long: "w-4/5",
      medium: "w-3/5",
      short: "w-2/5",
      tiny: "w-1/4",
    },
  },
  defaultVariants: { width: "medium" },
});

const skeletonSizeVariants = cva("", {
  variants: {
    size: {
      text: "h-3.5",
      heading: "h-6",
    },
  },
  defaultVariants: { size: "text" },
});

export interface SkeletonProps
  extends HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof skeletonVariants> {
  width?: "full" | "long" | "medium" | "short" | "tiny";
  size?: "text" | "heading";
}

function blockClassName(
  width: NonNullable<SkeletonProps["width"]>,
  size: NonNullable<SkeletonProps["size"]>,
  extra?: string,
): string {
  return cn(
    "ui-skeleton-shimmer rounded-[var(--ui-radius-md)] bg-[var(--ui-muted)]",
    skeletonWidthVariants({ width }),
    skeletonSizeVariants({ size }),
    extra,
  );
}

export const Skeleton = forwardRef<HTMLDivElement, SkeletonProps>(
  (
    { className, variant, width = "medium", size = "text", children, ...props },
    ref,
  ) => {
    const resolvedVariant = variant ?? "text";
    const mediaClassName =
      "ui-skeleton-shimmer w-full rounded-[var(--ui-radius-lg)] bg-[var(--ui-muted)]";

    let content: ReactNode;

    if (children) {
      content = children;
    } else if (resolvedVariant === "product") {
      content = (
        <>
          <div className={cn(mediaClassName, "aspect-[4/5]")} />
          <div className={blockClassName(width, "text")} />
          <div className={blockClassName("short", "text")} />
        </>
      );
    } else if (resolvedVariant === "row") {
      content = (
        <>
          <div className="ui-skeleton-shimmer size-10 shrink-0 rounded-[var(--ui-radius-full)] bg-[var(--ui-muted)]" />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className={blockClassName(width, "text")} />
            <div className={blockClassName("short", "text")} />
          </div>
        </>
      );
    } else if (resolvedVariant === "detail") {
      content = (
        <>
          <div className={cn(mediaClassName, "aspect-video")} />
          <div className={blockClassName(width, "heading")} />
          <div className={blockClassName("long", "text")} />
          <div className={blockClassName("medium", "text")} />
        </>
      );
    } else if (resolvedVariant === "media") {
      content = <div className={cn(mediaClassName, "aspect-video")} />;
    } else {
      content = <div className={blockClassName(width, size)} />;
    }

    return (
      <div
        ref={ref}
        aria-hidden="true"
        data-slot="skeleton"
        data-variant={resolvedVariant}
        data-width={width}
        data-size={size}
        className={cn(skeletonVariants({ variant }), className)}
        {...props}
      >
        {content}
      </div>
    );
  },
);
Skeleton.displayName = "Skeleton";

export { skeletonSizeVariants, skeletonVariants, skeletonWidthVariants };
