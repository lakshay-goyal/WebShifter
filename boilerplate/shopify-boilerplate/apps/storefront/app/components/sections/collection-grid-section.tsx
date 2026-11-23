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

import {
  CollectionCard,
  type CollectionCardData,
} from "~/components/CollectionCard";

import {
  SectionIntro,
  useSectionHeadingId,
  type SectionAction,
} from "./section-intro";

export interface CollectionGridSectionProps {
  id?: string;
  collections: readonly CollectionCardData[];
  heading: ReactNode;
  eyebrow?: ReactNode;
  description?: ReactNode;
  action?: SectionAction | null;
  columns?: 2 | 3 | 4;
  priorityCount?: number;
  renderCollection?: (collection: CollectionCardData, index: number) => ReactNode;
  emptyTitle?: ReactNode;
  emptyDescription?: ReactNode;
  emptyAction?: ReactNode;
  tone?: SectionTone;
  spacing?: SectionSpacing;
  container?: ContainerMax;
  className?: string;
}

export function CollectionGridSection({
  id,
  collections,
  heading,
  eyebrow,
  description,
  action,
  columns = 3,
  priorityCount = 1,
  renderCollection,
  emptyTitle = "No collections found",
  emptyDescription = "New collections will appear here when they are published.",
  emptyAction,
  tone = "transparent",
  spacing = "md",
  container = "wide",
  className,
}: CollectionGridSectionProps) {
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
        {collections.length > 0 ? (
          <Grid as="ul" role="list" columns={columns} gap="lg" className="contain-paint">
            {collections.map((collection, index) => (
              <li key={collection.handle} className="min-w-0">
                {renderCollection ? (
                  renderCollection(collection, index)
                ) : (
                  <CollectionCard
                    collection={collection}
                    priority={index < priorityCount}
                  />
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
