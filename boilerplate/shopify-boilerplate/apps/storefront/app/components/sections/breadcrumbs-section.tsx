import { buildBreadcrumbJsonLd } from "@agency/commerce-core";
import { cn } from "@agency/components";

import { TextLink } from "~/components/ui";

export interface BreadcrumbItem {
  label: string;
  /** Omit on the current page; `currentPath` fills it for JSON-LD. */
  to?: string;
}

export interface BreadcrumbsSectionProps {
  items: readonly BreadcrumbItem[];
  /** Absolute store origin, used only for structured data. */
  origin?: string;
  currentPath?: string;
  includeJsonLd?: boolean;
  ariaLabel?: string;
  className?: string;
}

export function BreadcrumbsSection({
  items,
  origin,
  currentPath,
  includeJsonLd = true,
  ariaLabel = "Breadcrumb",
  className,
}: BreadcrumbsSectionProps) {
  if (items.length === 0) return null;

  const jsonLdItems = origin
    ? items.flatMap((item, index) => {
        const path =
          item.to ?? (index === items.length - 1 ? currentPath : undefined);
        return path ? [{ name: item.label, url: path }] : [];
      })
    : [];

  return (
    <>
      {includeJsonLd && origin && jsonLdItems.length > 0 ? (
        <script type="application/ld+json">
          {JSON.stringify(buildBreadcrumbJsonLd(jsonLdItems, origin))}
        </script>
      ) : null}
      <nav aria-label={ariaLabel} className={cn("mb-6", className)}>
        <ol className="text-on-surface-secondary flex flex-wrap items-center gap-1.5 text-sm">
          {items.map((item, index) => {
            const isLast = index === items.length - 1;
            return (
              <li key={`${item.label}-${index}`} className="flex items-center gap-1.5">
                {index > 0 ? (
                  <span aria-hidden="true" className="text-on-surface-secondary/60">
                    /
                  </span>
                ) : null}
                {item.to && !isLast ? (
                  <TextLink
                    to={item.to}
                    variant="navigation"
                    className="hover:text-on-surface inline-flex min-h-9 items-center"
                  >
                    {item.label}
                  </TextLink>
                ) : (
                  <span
                    aria-current={isLast ? "page" : undefined}
                    className={isLast ? "text-on-surface font-medium" : undefined}
                  >
                    {item.label}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </nav>
    </>
  );
}
