import {
  Container,
  Grid,
  Progress,
  Rating,
  Section,
  type SectionSpacing,
  type SectionTone,
} from "@agency/components";
import type { ReactNode } from "react";

import {
  SectionIntro,
  useSectionHeadingId,
  type SectionAction,
} from "./section-intro";

export interface ProductReview {
  id?: string;
  author: string;
  rating: number;
  title?: string;
  body: ReactNode;
  date?: string;
  verified?: boolean;
}

export interface ProductReviewsSectionProps {
  id?: string;
  heading: ReactNode;
  eyebrow?: ReactNode;
  description?: ReactNode;
  action?: SectionAction | null;
  /** Real aggregate values from the review provider. */
  averageRating: number;
  totalCount: number;
  /** Count per star, keyed 1–5. */
  distribution?: Readonly<Record<1 | 2 | 3 | 4 | 5, number>>;
  reviews: readonly ProductReview[];
  columns?: 1 | 2 | 3;
  ratingLabel?: string;
  reviewCountLabel?: (count: number) => ReactNode;
  verifiedLabel?: ReactNode;
  emptyState?: ReactNode;
  tone?: SectionTone;
  spacing?: SectionSpacing;
  className?: string;
}

export function ProductReviewsSection({
  id,
  heading,
  eyebrow,
  description,
  action,
  averageRating,
  totalCount,
  distribution,
  reviews,
  columns = 3,
  ratingLabel = "Average customer rating",
  reviewCountLabel = (count) => `${count} ${count === 1 ? "review" : "reviews"}`,
  verifiedLabel = "Verified buyer",
  emptyState = "No reviews yet.",
  tone = "transparent",
  spacing = "md",
  className,
}: ProductReviewsSectionProps) {
  const headingId = useSectionHeadingId(id ? `${id}-heading` : undefined);
  const distributionTotal =
    distribution === undefined
      ? 0
      : Object.values(distribution).reduce((total, value) => total + value, 0);

  return (
    <Section
      id={id}
      spacing={spacing}
      tone={tone}
      container="none"
      aria-labelledby={headingId}
      className={className}
    >
      <Container max="wide" gutter="md">
        <SectionIntro
          id={headingId}
          eyebrow={eyebrow}
          title={heading}
          description={description}
          action={action}
        />
        <div className="grid gap-8 lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start">
          <aside className="border-border rounded-card border p-4" aria-label={ratingLabel}>
            <Rating
              variant="stars"
              value={averageRating}
              count={totalCount}
              label={ratingLabel}
              readOnly
            />
            <p className="text-on-surface-secondary mt-2 text-sm">
              {reviewCountLabel(totalCount)}
            </p>
            {distribution ? (
              <ul role="list" className="mt-4 flex flex-col gap-1.5">
                {([5, 4, 3, 2, 1] as const).map((stars) => {
                  const count = distribution[stars] ?? 0;
                  const percentage =
                    distributionTotal > 0 ? (count / distributionTotal) * 100 : 0;
                  return (
                    <li key={stars} className="flex items-center gap-2 text-xs">
                      <span className="text-on-surface-secondary w-8 shrink-0">{stars}★</span>
                      <Progress
                        value={percentage}
                        state="determinate"
                        aria-label={`${stars} star reviews`}
                        className="min-w-0 flex-1"
                      />
                      <span className="text-on-surface-secondary w-8 shrink-0 text-end tabular-nums">
                        {count}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </aside>
          <div className="min-w-0">
            {reviews.length > 0 ? (
              <Grid as="ul" role="list" columns={columns} gap="md" className="m-0 list-none p-0">
                {reviews.map((review, index) => (
                  <li
                    key={review.id ?? `${review.author}-${index}`}
                    className="border-border rounded-card flex min-w-0 flex-col gap-2 border p-4"
                  >
                    <Rating value={review.rating} readOnly size="sm" label={`${review.author} rating`} />
                    {review.title ? (
                      <p className="text-on-surface text-sm font-medium">{review.title}</p>
                    ) : null}
                    <div className="type-body-sm text-on-surface-secondary">{review.body}</div>
                    <div className="text-on-surface-secondary mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                      <span className="text-on-surface font-medium">{review.author}</span>
                      {review.verified ? <span>· {verifiedLabel}</span> : null}
                      {review.date ? (
                        <time dateTime={review.date} className="ms-auto">
                          {review.date}
                        </time>
                      ) : null}
                    </div>
                  </li>
                ))}
              </Grid>
            ) : (
              <p className="text-on-surface-secondary text-sm">{emptyState}</p>
            )}
          </div>
        </div>
      </Container>
    </Section>
  );
}
