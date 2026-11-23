import { cva, type VariantProps } from "class-variance-authority";
import {
  createElement,
  forwardRef,
  useId,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { Container } from "../layouts";
import { cn } from "../lib/cn";

const logoCloudVariants = cva("min-w-0", {
  variants: {
    variant: {
      grid: "",
      rail: "",
      inline: "",
    },
  },
  defaultVariants: { variant: "grid" },
});

export type LogoCloudVariant = NonNullable<
  VariantProps<typeof logoCloudVariants>["variant"]
>;
export type LogoCloudHeadingTag = "h2" | "h3" | "h4";

export interface LogoCloudImage {
  src: string;
  /** Defaults to the item name. Use an empty alt only for an adjacent text label. */
  alt?: string;
  srcSet?: string;
  sizes?: string;
  width?: number;
  height?: number;
}

export interface LogoCloudItem {
  id?: string;
  /** Accessible and fallback text name for the retailer, publication or client. */
  name: string;
  image?: LogoCloudImage;
  href?: string;
}

export interface LogoCloudProps
  extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  variant?: LogoCloudVariant;
  items: readonly LogoCloudItem[];
  heading?: ReactNode;
  headingAs?: LogoCloudHeadingTag;
  /** Accessible name when no visible heading is present. */
  label?: string;
}

export const LogoCloud = forwardRef<HTMLElement, LogoCloudProps>(
  (
    {
      className,
      variant = "grid",
      items,
      heading,
      headingAs = "h2",
      label = "Featured brands",
      "aria-labelledby": ariaLabelledBy,
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const headingId = heading !== undefined ? `${generatedId}-heading` : undefined;
    const Heading = headingAs;

    return (
      <section
        ref={ref}
        data-slot="logo-cloud"
        data-variant={variant}
        data-state={items.length === 0 ? "empty" : "ready"}
        aria-labelledby={ariaLabelledBy ?? headingId}
        aria-label={ariaLabelledBy === undefined && headingId === undefined ? label : undefined}
        className={cn(
          logoCloudVariants({ variant }),
          "py-[var(--ui-logo-cloud-spacing,2rem)]",
          className,
        )}
        {...props}
      >
        <Container max="wide">
          {heading !== undefined
            ? createElement(
                Heading,
                {
                  id: headingId,
                  "data-slot": "logo-cloud-heading",
                  className:
                    "m-0 mb-[var(--ui-logo-cloud-heading-gap,1.5rem)] text-center text-[length:var(--ui-logo-cloud-heading-size,var(--ui-font-size-sm))] font-medium uppercase tracking-[0.12em] text-[var(--ui-muted-foreground)] text-balance [overflow-wrap:anywhere]",
                },
                heading,
              )
            : null}

          {items.length > 0 ? (
            <ul
              data-slot="logo-cloud-list"
              aria-label={headingId === undefined && ariaLabelledBy === undefined ? label : undefined}
              className={cn(
                "m-0 min-w-0 list-none p-0",
                variant === "grid" &&
                  "grid grid-cols-2 gap-[var(--ui-logo-cloud-gap,1rem)] sm:grid-cols-3 lg:grid-cols-[repeat(auto-fit,minmax(min(100%,var(--ui-logo-cloud-column,9rem)),1fr))]",
                variant === "inline" &&
                  "flex flex-wrap items-center justify-center gap-[var(--ui-logo-cloud-gap,2rem)]",
                variant === "rail" &&
                  "grid auto-cols-[minmax(var(--ui-logo-cloud-rail-width,11rem),1fr)] grid-flow-col gap-[var(--ui-logo-cloud-gap,1rem)] overflow-x-auto overscroll-x-contain pb-3 [scrollbar-width:thin] [scroll-snap-type:x_mandatory]",
              )}
            >
              {items.map((item, index) => {
                const content = (
                  <>
                    {item.image !== undefined ? (
                      <img
                        data-slot="logo-cloud-image"
                        src={item.image.src}
                        srcSet={item.image.srcSet}
                        sizes={item.image.sizes ?? "11rem"}
                        alt={item.image.alt ?? item.name}
                        width={item.image.width ?? 176}
                        height={item.image.height ?? 64}
                        loading="lazy"
                        className="h-[var(--ui-logo-cloud-image-height,2.5rem)] w-auto max-w-[var(--ui-logo-cloud-image-width,10rem)] object-contain"
                      />
                    ) : (

                      <span
                        data-slot="logo-cloud-name"
                        className="max-w-full text-center text-[length:var(--ui-logo-cloud-text-size,var(--ui-font-size-lg))] font-semibold leading-tight [overflow-wrap:anywhere]"
                      >
                        {item.name}
                      </span>
                    )}
                  </>
                );

                return (
                  <li
                    key={item.id ?? `${item.name}-${index}`}
                    data-slot="logo-cloud-item"
                    className={cn("min-w-0", variant === "rail" && "snap-start")}
                  >
                    {item.href !== undefined ? (
                      <a
                        data-slot="logo-cloud-link"
                        href={item.href}
                        className="flex min-h-[var(--ui-logo-cloud-item-height,5rem)] min-w-0 items-center justify-center rounded-[var(--ui-logo-cloud-radius,var(--ui-radius-md))] px-4 py-3 text-center text-[var(--ui-muted-foreground)] no-underline transition-colors ui-focus-ring hover:bg-[var(--ui-subtle)] hover:text-[var(--ui-foreground)]"
                      >
                        {content}
                      </a>
                    ) : (
                      <div
                        data-slot="logo-cloud-content"
                        className="flex min-h-[var(--ui-logo-cloud-item-height,5rem)] min-w-0 items-center justify-center rounded-[var(--ui-logo-cloud-radius,var(--ui-radius-md))] px-4 py-3 text-[var(--ui-muted-foreground)]"
                      >
                        {content}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : null}
        </Container>
      </section>
    );
  },
);
LogoCloud.displayName = "LogoCloud";

export { logoCloudVariants };
