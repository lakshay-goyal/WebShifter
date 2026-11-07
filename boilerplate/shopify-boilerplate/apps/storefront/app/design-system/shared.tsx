import { cn } from "@agency/components";
import type { ReactNode } from "react";

/**
 * The only local asset used by the gallery. The storefront ships this SVG, so
 * every media slot renders a real file instead of a broken image.
 */
export const SAMPLE_IMAGE = "/favicon.svg";

export type GallerySectionProps = {
  id: string;
  title: string;
  description?: ReactNode;
  children: ReactNode;
};

/**
 * One top-level gallery chapter. It owns the h2/anchor pairing so every
 * section exposes a stable, unique landmark target.
 */
export function GallerySection({ id, title, description, children }: GallerySectionProps) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      className="scroll-mt-28 border-t border-[var(--ui-border)] py-10 first:border-t-0 first:pt-0"
    >
      <div className="mb-6 max-w-3xl">
        <h2
          id={`${id}-heading`}
          className="text-2xl font-semibold tracking-tight text-[var(--ui-foreground)] sm:text-3xl"
        >
          {title}
        </h2>
        {description ? (
          <p className="mt-2 text-sm leading-relaxed text-[var(--ui-muted-foreground)]">
            {description}
          </p>
        ) : null}
      </div>
      <div className="grid min-w-0 gap-5">{children}</div>
    </section>
  );
}

export type GalleryGroupProps = {
  id: string;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  /**
   * Heading level used for the group label. Patterns that render their own
   * h2/h3 headings should use `p` so the gallery never inserts an out-of-order
   * heading above them.
   */
  headingAs?: "h3" | "p";
};

/** A labelled cluster of examples inside a gallery chapter. */
export function GalleryGroup({
  id,
  title,
  description,
  children,
  headingAs = "h3",
}: GalleryGroupProps) {
  const Heading = headingAs;

  return (
    <div aria-labelledby={`${id}-heading`} className="grid min-w-0 gap-3">
      <div>
        <Heading
          id={`${id}-heading`}
          className="text-base font-semibold text-[var(--ui-foreground)]"
        >
          {title}
        </Heading>
        {description ? (
          <p className="mt-1 text-sm text-[var(--ui-muted-foreground)]">{description}</p>
        ) : null}
      </div>
      {children}
    </div>
  );
}

export type ExampleProps = {
  title: string;
  note?: ReactNode;
  children: ReactNode;
  /** Extra classes on the tile itself, for example an explicit grid span. */
  className?: string;
  /** Extra classes on the inner content area. */
  contentClassName?: string;
  /** Span the full gallery row from the small breakpoint up. */
  wide?: boolean;
};

/**
 * A single canvas tile. Tiles paint with `--ui-*` tokens so they switch with
 * the theme preview, while the page shell keeps the storefront tokens.
 */
export function Example({
  title,
  note,
  children,
  className,
  contentClassName,
  wide = false,
}: ExampleProps) {
  return (
    <div
      className={cn(
        "min-w-0 rounded-[var(--ui-radius-card)] border border-[var(--ui-border)] bg-[var(--ui-card)] p-4 text-[var(--ui-card-foreground)]",
        wide && "sm:col-span-2 xl:col-span-3",
        className,
      )}
    >
      <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-[var(--ui-muted-foreground)]">
        {title}
      </p>
      {note ? (
        <p className="mt-1 text-xs leading-relaxed text-[var(--ui-muted-foreground)]">{note}</p>
      ) : null}
      <div className={cn("mt-3 min-w-0", contentClassName)}>{children}</div>
    </div>
  );
}

/** A wrapping, responsive row for compact variant matrices. */
export function Row({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-wrap items-center gap-3", className)}>{children}</div>
  );
}

/** Two-or-three-up grid that collapses cleanly at 320px. */
export function GalleryGrid({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-3", className)}>
      {children}
    </div>
  );
}

/** Fictional sample data disclaimer used by commerce-heavy chapters. */
export function SampleDataNote() {
  return (
    <p className="rounded-[var(--ui-radius-md)] border border-dashed border-[var(--ui-border)] px-3 py-2 text-xs text-[var(--ui-muted-foreground)]">
      Sample data only. Product names, prices, orders and delivery dates are fictional and are
      never presented as live agency pricing or availability.
    </p>
  );
}
