import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Container,
  Grid,
  cn,
  type ContainerMax,
} from "@agency/components";
import type { ReactNode } from "react";

export interface ProductDetailsSectionProps {
  id?: string;
  breadcrumbs?: ReactNode;
  media: ReactNode;
  info: ReactNode;
  details?: ReactNode;
  related?: ReactNode;
  layout?: "media-start" | "media-end";
  stickyInfo?: boolean;
  container?: ContainerMax;
  className?: string;
}

/**
 * Responsive product-detail layout. The media and purchase panel stay as slots
 * so Hydrogen forms, a REST product, or a CMS-driven PDP can all use the same
 * section without duplicating page structure.
 */
export function ProductDetailsSection({
  id,
  breadcrumbs,
  media,
  info,
  details,
  related,
  layout = "media-start",
  stickyInfo = true,
  container = "wide",
  className,
}: ProductDetailsSectionProps) {
  return (
    <section id={id} data-slot="product-details-section" className={className}>
      <Container max={container}>
        {breadcrumbs}
        <div className="grid grid-cols-1 gap-6 md:gap-12 lg:grid-cols-2">
          <div className={cn("min-w-0", layout === "media-end" && "lg:order-2")}>{media}</div>
          <div
            className={cn(
              "min-w-0",
              layout === "media-end" && "lg:order-1",
              stickyInfo && "lg:sticky lg:top-8 lg:self-start",
            )}
          >
            {info}
          </div>
        </div>
        {details ? <div className="mt-12">{details}</div> : null}
        {related ? <div className="mt-16">{related}</div> : null}
      </Container>
    </section>
  );
}

export interface ProductAccordionItem {
  id?: string;
  title: ReactNode;
  content: ReactNode;
}

export interface ProductAccordionSectionProps {
  items: readonly ProductAccordionItem[];
  variant?: "divided" | "boxed" | "soft" | "plain";
  sign?: "default" | "chevron" | "plus";
  allowMultiple?: boolean;
  defaultOpen?: string | string[] | null;
  heading?: ReactNode;
  className?: string;
}

/** Description, shipping, returns, size guide and care blocks. */
export function ProductAccordionSection({
  items,
  variant = "divided",
  sign = "chevron",
  allowMultiple = true,
  defaultOpen,
  heading,
  className,
}: ProductAccordionSectionProps) {
  if (items.length === 0) return null;

  return (
    <div className={className}>
      {heading ? <h2 className="type-heading-sm text-on-surface mb-3">{heading}</h2> : null}
      <Accordion variant={variant} sign={sign} allowMultiple={allowMultiple} defaultOpen={defaultOpen}>
        {items.map((item, index) => (
          <AccordionItem key={item.id ?? index} value={item.id ?? String(index)}>
            <AccordionTrigger>{item.title}</AccordionTrigger>
            <AccordionContent>{item.content}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </div>
  );
}

export interface TrustBadgeItem {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
}

export interface TrustBadgesSectionProps {
  items: readonly TrustBadgeItem[];
  columns?: 2 | 3 | 4;
  className?: string;
}

/** Reusable shipping/returns/warranty/payment trust strip. */
export function TrustBadgesSection({
  items,
  columns = 4,
  className,
}: TrustBadgesSectionProps) {
  if (items.length === 0) return null;

  return (
    <Grid as="ul" role="list" columns={columns} gap="md" className={className}>
      {items.map((item, index) => (
        <li
          key={index}
          className="border-border bg-surface flex min-w-0 items-start gap-3 rounded-card border p-4"
        >
          {item.icon ? (
            <span
              aria-hidden="true"
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--ui-accent)] text-[var(--ui-accent-foreground)] [&_svg]:size-5"
            >
              {item.icon}
            </span>
          ) : null}
          <div className="min-w-0">
            <p className="text-on-surface text-sm font-medium">{item.title}</p>
            {item.description ? (
              <p className="text-on-surface-secondary mt-1 text-xs leading-relaxed">
                {item.description}
              </p>
            ) : null}
          </div>
        </li>
      ))}
    </Grid>
  );
}
