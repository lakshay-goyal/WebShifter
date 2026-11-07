import {
  Container,
  EmptyState,
  Grid,
  Section,
  type ContainerMax,
  type SectionSpacing,
  type SectionTone,
} from "@agency/components";
import type { ReactNode } from "react";

import { ProductCard, type ProductCardData } from "~/components/ProductCard";

import {
  SectionIntro,
  useSectionHeadingId,
  type SectionAction,
} from "./section-intro";

export interface ProductGridSectionProps<T extends ProductCardData = ProductCardData> {
  id?: string;
  products: readonly T[];
  heading: ReactNode;
  eyebrow?: ReactNode;
  description?: ReactNode;
  action?: SectionAction | null;
  columns?: 2 | 3 | 4;
  priorityCount?: number;
  renderProduct?: (product: T, index: number) => ReactNode;
  emptyTitle?: ReactNode;
  emptyDescription?: ReactNode;
  emptyAction?: ReactNode;
  tone?: SectionTone;
  spacing?: SectionSpacing;
  container?: ContainerMax;
  className?: string;
}

/**
 * Product grid with a tunable heading, card renderer, column count and empty
 * state. By default it renders the storefront's real `ProductCard`; pass
 * `renderProduct` to use a different card per client.
 */
export function ProductGridSection<T extends ProductCardData = ProductCardData>({
  id,
  products,
  heading,
  eyebrow,
  description,
  action,
  columns = 4,
  priorityCount = 2,
  renderProduct,
  emptyTitle = "No products found",
  emptyDescription = "Try a different collection or remove some filters.",
  emptyAction,
  tone = "transparent",
  spacing = "md",
  container = "wide",
  className,
}: ProductGridSectionProps<T>) {
  const headingId = useSectionHeadingId(id ? `${id}-heading` : undefined);

  return (
    <Section
      id={id}
      spacing={spacing}
      tone={tone}
      container="none"
      aria-labelledby={headingId}
      className={className}
    >
      <Container max={container}>
        <SectionIntro
          id={headingId}
          eyebrow={eyebrow}
          title={heading}
          description={description}
          action={action}
        />
        {products.length > 0 ? (
          <Grid as="ul" role="list" columns={columns} gap="lg" className="contain-paint">
            {products.map((product, index) => (
              <li key={product.handle} className="min-w-0">
                {renderProduct ? (
                  renderProduct(product, index)
                ) : (
                  <ProductCard product={product} priority={index < priorityCount} />
                )}
              </li>
            ))}
          </Grid>
        ) : (
          <EmptyState
            variant="panel"
            title={emptyTitle}
            description={emptyDescription}
            actions={emptyAction}
          />
        )}
      </Container>
    </Section>
  );
}
