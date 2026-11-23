import { cva, type VariantProps } from "class-variance-authority";
import {
  forwardRef,
  useId,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { Rating } from "../commerce";
import { Badge, Card, Image } from "../content";
import { EmptyState, Progress, Skeleton } from "../feedback";
import { cn } from "../lib/cn";

const reviewsSectionVariants = cva(
  "min-w-0 text-[var(--ui-foreground)] [overflow-wrap:anywhere]",
  {
    variants: {
      variant: {
        summary: "",
        cards: "",
        editorial:
          "border-y border-[var(--ui-border)] bg-[var(--ui-reviews-surface,var(--ui-background))] py-[var(--ui-reviews-space,var(--ui-section-space))]",
      },
    },
    defaultVariants: { variant: "summary" },
  },
);

export type ReviewsSectionVariant = NonNullable<
  VariantProps<typeof reviewsSectionVariants>["variant"]
>;

export interface ReviewsRatingSummary {
  /** Genuine aggregate rating supplied by the review platform. */
  average: number;
  /** Total represented by the aggregate, not the current page length. */
  count: number;
  max?: number;
}

export interface ReviewDistributionItem {
  rating: number;
  count: number;
  label?: string;
  /** Fully localized alternative to the generated English progress label. */
  accessibilityLabel?: string;
}

export interface ReviewRating {
  value: number;
  max?: number;
  label?: string;
}

export interface ReviewDate {
  /** Machine-readable ISO date or datetime. No date parsing is done in the component. */
  dateTime: string;
  /** Caller's localized display value, keeping SSR and hydration identical. */
  label: ReactNode;
}

interface ReviewMediaBase {
  id?: string;
  src: string;
  width?: number;
  height?: number;
}

export interface ReviewImageMedia extends ReviewMediaBase {
  type: "image";
  alt: string;
  srcSet?: string;
  sizes?: string;
}

export interface ReviewMediaCaption {
  src: string;
  srcLang: string;
  label: string;
  kind?: "captions" | "subtitles" | "descriptions" | "chapters" | "metadata";
  default?: boolean;
}

export interface ReviewVideoMedia extends ReviewMediaBase {
  type: "video";
  label: string;
  poster?: string;
  captions?: readonly ReviewMediaCaption[];
}

export type ReviewMedia = ReviewImageMedia | ReviewVideoMedia;

export interface ReviewItem {
  id: string;
  author: ReactNode;
  title?: ReactNode;
  body: ReactNode;
  rating?: ReviewRating;
  date?: ReviewDate;
  /** Rendered only when the source explicitly confirms verification. */
  verified?: boolean;
  verifiedLabel?: ReactNode;
  source?: ReactNode;
  media?: readonly ReviewMedia[];
  /** Caller-owned helpful/report/moderation actions. */
  actions?: ReactNode;
}

export interface ReviewsSectionProps
  extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  variant?: ReviewsSectionVariant;
  heading?: ReactNode;
  headingAs?: "h2" | "h3";
  description?: ReactNode;
  /** Omit only when the platform has no trustworthy aggregate to display. */
  summary?: ReviewsRatingSummary | null;
  distribution?: readonly ReviewDistributionItem[];
  reviews: readonly ReviewItem[];
  locale?: string | string[];
  /** Header actions such as a real review-form link or button. */
  actions?: ReactNode;
  /** Caller-owned Pagination or load-more controls; no page state is inferred. */
  pagination?: ReactNode;
  loading?: boolean;
  loadingCount?: number;
  loadingLabel?: string;
  /** Render caller-owned error and recovery UI. Loading takes precedence. */
  error?: ReactNode;
  /** Confirmed zero-review UI, not a network/request state. */
  empty?: ReactNode;
  summaryLabel?: string;
  distributionLabel?: ReactNode;
  listLabel?: string;
  mediaLabel?: string;
  verifiedLabel?: ReactNode;
}

function ReviewMediaContent({ media }: { media: ReviewMedia }) {
  if (media.type === "video") {
    return (
      <div className="relative aspect-video overflow-hidden rounded-[var(--ui-reviews-media-radius,var(--ui-radius-md))] bg-[var(--ui-muted)]">
        <video
          data-slot="review-video"
          className="absolute inset-0 size-full object-contain"
          controls
          playsInline
          preload="none"
          poster={media.poster}
          width={media.width}
          height={media.height}
          aria-label={media.label}
        >
          <source src={media.src} />
          {media.captions?.map((track, index) => (
            <track
              key={`${track.src}-${index}`}
              src={track.src}
              srcLang={track.srcLang}
              label={track.label}
              kind={track.kind ?? "captions"}
              default={track.default}
            />
          ))}
        </video>
      </div>
    );
  }

  return (
    <Image
      data-slot="review-image"
      src={media.src}
      srcSet={media.srcSet}
      sizes={media.sizes}
      alt={media.alt}
      width={media.width}
      height={media.height}
      ratio="square"
      radius="md"
      fit="cover"
      loading="lazy"
      decoding="async"
      frameClassName="rounded-[var(--ui-reviews-media-radius,var(--ui-radius-md))]"
    />
  );
}

function ReviewsLoading({ count, label }: { count: number; label: string }) {
  return (
    <div data-slot="reviews-loading" className="grid min-w-0 gap-4">
      <span role="status" className="sr-only">
        {label}
      </span>
      <div className="rounded-[var(--ui-radius-card)] border border-[var(--ui-border)] p-4">
        <Skeleton variant="row" width="short" />
        <div className="mt-4 grid gap-2">
          <Skeleton width="long" />
          <Skeleton width="medium" />
          <Skeleton width="short" />
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {Array.from({ length: count }, (_, index) => (
          <div
            key={index}
            className="rounded-[var(--ui-radius-card)] border border-[var(--ui-border)] p-4"
          >
            <Skeleton variant="row" width="medium" />
            <div className="mt-4 grid gap-2">
              <Skeleton width="long" />
              <Skeleton width="full" />
              <Skeleton width="medium" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export const ReviewsSection = forwardRef<HTMLElement, ReviewsSectionProps>(
  (
    {
      className,
      variant = "summary",
      heading,
      headingAs = "h2",
      description,
      summary,
      distribution,
      reviews,
      locale,
      actions,
      pagination,
      loading = false,
      loadingCount = 3,
      loadingLabel = "Loading reviews",
      error,
      empty,
      summaryLabel = "Customer rating",
      distributionLabel = "Rating distribution",
      listLabel = "Customer reviews",
      mediaLabel = "Review media",
      verifiedLabel = "Verified",
      "aria-label": ariaLabel,
      "aria-labelledby": ariaLabelledBy,
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const headingId = `${generatedId}-heading`;
    const distributionHeadingId = `${generatedId}-distribution`;
    const Heading = headingAs;
    const SectionHeading = headingAs === "h2" ? "h3" : "h4";
    const hasError = error !== undefined && error !== null;
    const state = loading
      ? "loading"
      : hasError
        ? "error"
        : reviews.length === 0
          ? "empty"
          : "ready";
    const safeLoadingCount = Number.isFinite(loadingCount)
      ? Math.max(1, Math.min(6, Math.floor(loadingCount)))
      : 3;

    const summarySlot = summary !== undefined && summary !== null ? (
      <aside
        data-slot="reviews-summary"
        aria-label={summaryLabel}
        className={cn(
          "min-w-0 rounded-[var(--ui-reviews-summary-radius,var(--ui-radius-card))] bg-[var(--ui-reviews-summary-surface,var(--ui-muted))] p-[var(--ui-reviews-summary-padding,1.25rem)]",
          variant === "editorial" && "lg:sticky lg:top-6 lg:self-start",
        )}
      >
        <Rating
          data-slot="reviews-aggregate-rating"
          variant="stars"
          size="lg"
          value={summary.average}
          max={summary.max ?? 5}
          count={summary.count}
          label={summaryLabel}
          locale={locale}
        />

        {distribution !== undefined && distribution.length > 0 ? (
          <section
            data-slot="reviews-distribution"
            aria-labelledby={distributionHeadingId}
            className="mt-5 border-t border-[var(--ui-border)] pt-4"
          >
            <SectionHeading
              id={distributionHeadingId}
              className="m-0 mb-3 text-sm font-semibold text-[var(--ui-foreground)]"
            >
              {distributionLabel}
            </SectionHeading>
            <ol className="m-0 grid list-none gap-2 p-0">
              {distribution.map((item, index) => {
                const itemLabel = item.label ?? `${item.rating} stars`;
                const formattedCount = new Intl.NumberFormat(locale).format(item.count);
                const progressLabel = item.accessibilityLabel ??
                  `${itemLabel}: ${item.count} of ${summary.count} reviews`;
                return (
                  <li
                    key={`${item.rating}-${index}`}
                    data-slot="reviews-distribution-item"
                    data-rating={item.rating}
                    className="grid grid-cols-[minmax(4.5rem,auto)_minmax(3rem,1fr)_auto] items-center gap-2 text-xs"
                  >
                    <span className="text-[var(--ui-muted-foreground)]">{itemLabel}</span>
                    <Progress
                      variant="slim"
                      value={item.count}
                      max={Math.max(summary.count, 1)}
                      aria-label={progressLabel}
                      className="[&_[data-slot=progress-indicator]]:bg-[var(--ui-rating-star)]"
                    />
                    <span className="min-w-5 text-right tabular-nums text-[var(--ui-muted-foreground)]">
                      <span className="sr-only">{formattedCount} reviews</span>
                      <span aria-hidden="true">{formattedCount}</span>
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>
        ) : null}
      </aside>
    ) : null;

    const renderReview = (review: ReviewItem, index: number) => {
      const reviewHeadingId = `${generatedId}-review-${index}`;
      const reviewHeading = review.title ?? review.author;

      const article = (
        <article
          data-slot="review"
          data-review-id={review.id}
          aria-labelledby={reviewHeadingId}
          className={cn(
            "min-w-0",
            variant === "summary" &&
              "border-b border-[var(--ui-border)] py-[var(--ui-reviews-item-space,1.5rem)] first:pt-0 last:border-b-0 last:pb-0",
            variant === "editorial" &&
              "border-t border-[var(--ui-border)] py-[var(--ui-reviews-item-space,2rem)] first:pt-[var(--ui-reviews-item-space,2rem)]",
          )}
        >
          <header className="grid min-w-0 gap-3">
            {review.rating !== undefined ? (
              <Rating
                data-slot="review-rating"
                variant="compact"
                size="sm"
                value={review.rating.value}
                max={review.rating.max ?? summary?.max ?? 5}
                label={review.rating.label ?? "Review rating"}
                locale={locale}
              />
            ) : null}
            <SectionHeading
              id={reviewHeadingId}
              className="m-0 text-[length:var(--ui-reviews-review-title-size,var(--ui-font-size-md))] font-semibold leading-snug text-[var(--ui-foreground)]"
            >
              {reviewHeading}
            </SectionHeading>
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 text-sm text-[var(--ui-muted-foreground)]">
              {review.title !== undefined && review.title !== null ? (
                <span data-slot="review-author">{review.author}</span>
              ) : null}
              {review.verified === true ? (
                <Badge
                  data-slot="review-verified"
                  variant="soft"
                  tone="success"
                  size="sm"
                >
                  {review.verifiedLabel ?? verifiedLabel}
                </Badge>
              ) : null}
            </div>
          </header>

          <div
            data-slot="review-body"
            className="mt-4 max-w-[var(--ui-reviews-body-width,70ch)] text-[length:var(--ui-reviews-body-size,var(--ui-font-size-sm))] leading-[var(--ui-reviews-body-leading,1.7)] text-[var(--ui-foreground)] [&>*:first-child]:mt-0 [&>*:last-child]:mb-0"
          >
            {review.body}
          </div>

          {review.media !== undefined && review.media.length > 0 ? (
            <ul
              data-slot="review-media"
              aria-label={mediaLabel}
              className="m-0 mt-4 grid max-w-2xl list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3"
            >
              {review.media.map((media, mediaIndex) => (
                <li key={media.id ?? `${media.src}-${mediaIndex}`} className="min-w-0">
                  <ReviewMediaContent media={media} />
                </li>
              ))}
            </ul>
          ) : null}

          {review.date !== undefined || review.source !== undefined || review.actions !== undefined ? (
            <footer className="mt-4 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--ui-muted-foreground)]">
              {review.date !== undefined ? (
                <time data-slot="review-date" dateTime={review.date.dateTime}>
                  {review.date.label}
                </time>
              ) : null}
              {review.source !== undefined && review.source !== null ? (
                <span data-slot="review-source">{review.source}</span>
              ) : null}
              {review.actions !== undefined && review.actions !== null ? (
                <div data-slot="review-actions" className="flex flex-wrap items-center gap-2">
                  {review.actions}
                </div>
              ) : null}
            </footer>
          ) : null}
        </article>
      );

      return (
        <li key={review.id} className="min-w-0">
          {variant === "cards" ? (
            <Card
              variant="bordered"
              padding="lg"
              className="h-full rounded-[var(--ui-reviews-card-radius,var(--ui-radius-card))]"
            >
              {article}
            </Card>
          ) : (
            article
          )}
        </li>
      );
    };

    const reviewList = (
      <ol
        data-slot="reviews-list"
        aria-label={listLabel}
        className={cn(
          "m-0 min-w-0 list-none p-0",
          variant === "cards" ? "grid gap-4 md:grid-cols-2" : "grid",
        )}
      >
        {reviews.map(renderReview)}
      </ol>
    );

    let content: ReactNode;
    if (loading) {
      content = <ReviewsLoading count={safeLoadingCount} label={loadingLabel} />;
    } else if (hasError) {
      content = <div data-slot="reviews-error">{error}</div>;
    } else if (reviews.length === 0) {
      content = (
        <div className="grid min-w-0 gap-6">
          {summarySlot}
          <div data-slot="reviews-empty">
            {empty ?? (
              <EmptyState
                variant="panel"
                title="No reviews yet"
                titleAs={SectionHeading}
              />
            )}
          </div>
        </div>
      );
    } else if (variant === "editorial" && summarySlot !== null) {
      content = (
        <div className="grid min-w-0 items-start gap-[var(--ui-reviews-layout-gap,2rem)] lg:grid-cols-[minmax(15rem,0.32fr)_minmax(0,0.68fr)] lg:gap-x-[var(--ui-reviews-column-gap,3rem)]">
          {summarySlot}
          <div className="min-w-0">{reviewList}</div>
        </div>
      );
    } else {
      content = (
        <div className="grid min-w-0 gap-[var(--ui-reviews-layout-gap,2rem)]">
          {summarySlot}
          {reviewList}
        </div>
      );
    }

    return (
      <section
        ref={ref}
        data-slot="reviews-section"
        data-variant={variant}
        data-state={state}
        aria-label={heading === undefined ? ariaLabel ?? "Customer reviews" : ariaLabel}
        aria-labelledby={heading !== undefined ? ariaLabelledBy ?? headingId : ariaLabelledBy}
        aria-busy={loading || undefined}
        className={cn(reviewsSectionVariants({ variant }), className)}
        {...props}
      >
        {heading !== undefined || description !== undefined || actions !== undefined ? (
          <header
            data-slot="reviews-header"
            className="mb-[var(--ui-reviews-header-space,1.75rem)] flex min-w-0 flex-wrap items-end justify-between gap-4"
          >
            <div className="grid min-w-0 gap-2">
              {heading !== undefined ? (
                <Heading
                  id={headingId}
                  className="m-0 text-[length:var(--ui-reviews-heading-size,var(--ui-font-size-xl))] font-semibold leading-tight"
                >
                  {heading}
                </Heading>
              ) : null}
              {description !== undefined && description !== null ? (
                <div className="max-w-[var(--ui-reviews-description-width,65ch)] text-sm leading-relaxed text-[var(--ui-muted-foreground)]">
                  {description}
                </div>
              ) : null}
            </div>
            {actions !== undefined && actions !== null ? (
              <div data-slot="reviews-actions" className="flex shrink-0 flex-wrap gap-2">
                {actions}
              </div>
            ) : null}
          </header>
        ) : null}

        {content}

        {!loading && !hasError && reviews.length > 0 && pagination !== undefined && pagination !== null ? (
          <div
            data-slot="reviews-pagination"
            className="mt-[var(--ui-reviews-pagination-space,2rem)] min-w-0"
          >
            {pagination}
          </div>
        ) : null}
      </section>
    );
  },
);
ReviewsSection.displayName = "ReviewsSection";

export { reviewsSectionVariants };
