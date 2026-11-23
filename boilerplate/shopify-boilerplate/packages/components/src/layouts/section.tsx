import { cva, type VariantProps } from "class-variance-authority";
import {
  createElement,
  forwardRef,
  useId,
  type ElementType,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { cn } from "../lib/cn";
import { Container, type ContainerMax } from "./container";

const sectionVariants = cva("min-w-0", {
  variants: {
    spacing: {
      none: "py-0",
      sm: "py-8",
      md: "py-[var(--ui-section-space)]",
      lg: "py-20 lg:py-28",
      xl: "py-24 lg:py-36",
    },
    tone: {
      transparent: "",
      surface:
        "bg-[var(--ui-background)] text-[var(--ui-foreground)]",
      muted:
        "bg-[var(--ui-subtle)] text-[var(--ui-foreground)]",
      brand:
        "bg-[var(--ui-primary)] text-[var(--ui-primary-foreground)]",
    },
  },
  defaultVariants: { spacing: "md", tone: "transparent" },
});

export type SectionSpacing = NonNullable<VariantProps<typeof sectionVariants>["spacing"]>;
export type SectionTone = NonNullable<VariantProps<typeof sectionVariants>["tone"]>;
export type SectionHeadingTag = "h1" | "h2" | "h3" | "h4" | "h5" | "h6";

export interface SectionProps extends HTMLAttributes<HTMLElement> {
  as?: ElementType;
  spacing?: SectionSpacing;
  tone?: SectionTone;
  heading?: ReactNode;
  headingAs?: SectionHeadingTag;
  headingId?: string;
  description?: ReactNode;
  actions?: ReactNode;
  /** Wrap children in a Container. Defaults to `content`. */
  container?: ContainerMax | "none";
  children?: ReactNode;
}

/**
 * Consistent vertical rhythm and a clear heading for a composed page section.
 * Layout inside the section stays independent of the section spacing.
 */
export const Section = forwardRef<HTMLElement, SectionProps>(
  (
    {
      className,
      as,
      spacing,
      tone,
      heading,
      headingAs = "h2",
      headingId,
      description,
      actions,
      container = "content",
      children,
      id,
      "aria-labelledby": ariaLabelledBy,
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const resolvedHeadingId = headingId ?? (heading !== undefined ? `${generatedId}-heading` : undefined);
    const Component = (as ?? "section") as ElementType;
    const headingProps = resolvedHeadingId
      ? { id: resolvedHeadingId }
      : undefined;
    const Heading = headingAs;
    const hasHeader =
      heading !== undefined || description !== undefined || actions !== undefined;

    const body = (
      <>
        {hasHeader ? (
          <div
            data-slot="section-header"
            className="mb-6 grid gap-3 sm:mb-8 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end"
          >
            <div className="min-w-0">
              {heading !== undefined ? (
                createElement(
                  Heading,
                  {
                    ...headingProps,
                    "data-slot": "section-heading",
                    className:
                      "m-0 text-[var(--ui-font-size-xl)] font-semibold leading-tight tracking-[-0.01em] sm:text-2xl",
                  },
                  heading,
                )
              ) : null}
              {description !== undefined ? (
                <p
                  data-slot="section-description"
                  className="mt-2 max-w-prose text-sm leading-relaxed text-[var(--ui-muted-foreground)]"
                >
                  {description}
                </p>
              ) : null}
            </div>
            {actions !== undefined ? (
              <div data-slot="section-actions" className="flex flex-wrap items-center gap-2">
                {actions}
              </div>
            ) : null}
          </div>
        ) : null}
        {children}
      </>
    );

    const content =
      container === "none" ? (
        body
      ) : (
        <Container max={container}>{body}</Container>
      );

    return createElement(
      Component,
      {
        ref,
        id,
        "data-slot": "section",
        "data-spacing": spacing ?? "md",
        "data-tone": tone ?? "transparent",
        "aria-labelledby": ariaLabelledBy ?? resolvedHeadingId,
        className: cn(sectionVariants({ spacing, tone }), className),
        ...props,
      },
      content,
    );
  },
);
Section.displayName = "Section";

export { sectionVariants };
