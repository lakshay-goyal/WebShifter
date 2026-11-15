import { cva, type VariantProps } from "class-variance-authority";
import {
  createElement,
  forwardRef,
  useId,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { Image } from "../content";
import { Cluster, Container } from "../layouts";
import { cn } from "../lib/cn";

const promoShowcaseVariants = cva(
  "relative isolate min-w-0 overflow-hidden rounded-[var(--ui-promo-showcase-radius,var(--ui-radius-xl))]",
  {
    variants: {
      variant: {
        split: "grid md:grid-cols-2",
        overlay: "flex min-h-[var(--ui-promo-showcase-overlay-height,clamp(26rem,55vw,40rem))]",
        banner: "grid",
      },
      tone: {
        transparent: "border border-[var(--ui-border)]",
        surface: "bg-[var(--ui-card)] text-[var(--ui-card-foreground)]",
        muted: "bg-[var(--ui-muted)] text-[var(--ui-foreground)]",
        brand:
          "bg-[var(--ui-primary)] text-[var(--ui-primary-foreground)] [--ui-ring:var(--ui-primary-foreground)]",
      },
      align: {
        start: "",
        center: "",
      },
    },
    defaultVariants: { variant: "split", tone: "surface", align: "start" },
  },
);

export type PromoShowcaseVariant = NonNullable<
  VariantProps<typeof promoShowcaseVariants>["variant"]
>;
export type PromoShowcaseTone = NonNullable<
  VariantProps<typeof promoShowcaseVariants>["tone"]
>;
export type PromoShowcaseAlign = NonNullable<
  VariantProps<typeof promoShowcaseVariants>["align"]
>;
export type PromoShowcaseHeadingTag = "h1" | "h2" | "h3";
export type PromoShowcaseMediaPosition = "start" | "end";

export interface PromoShowcaseMediaImage {
  src: string;
  alt: string;
  srcSet?: string;
  sizes?: string;
  width?: number;
  height?: number;
}

export type PromoShowcaseMedia = PromoShowcaseMediaImage | ReactNode;

export interface PromoShowcaseProps
  extends Omit<HTMLAttributes<HTMLElement>, "title" | "align"> {
  variant?: PromoShowcaseVariant;
  tone?: PromoShowcaseTone;
  align?: PromoShowcaseAlign;
  media?: PromoShowcaseMedia;
  /** Visual side for split media only; copy remains first in DOM order. */
  mediaPosition?: PromoShowcaseMediaPosition;
  eyebrow?: ReactNode;
  title: ReactNode;
  titleAs?: PromoShowcaseHeadingTag;
  description?: ReactNode;
  /** Caller-supplied, already verified offer wording; no discount is inferred. */
  offer?: ReactNode;
  badge?: ReactNode;
  primaryAction?: ReactNode;
  secondaryAction?: ReactNode;
  legalText?: ReactNode;
}

function isImage(media: PromoShowcaseMedia | undefined): media is PromoShowcaseMediaImage {
  return (
    typeof media === "object" &&
    media !== null &&
    "src" in media &&
    typeof (media as { src?: unknown }).src === "string"
  );
}

export const PromoShowcase = forwardRef<HTMLElement, PromoShowcaseProps>(
  (
    {
      className,
      variant = "split",
      tone = "surface",
      align,
      media,
      mediaPosition = "end",
      eyebrow,
      title,
      titleAs = "h2",
      description,
      offer,
      badge,
      primaryAction,
      secondaryAction,
      legalText,
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const titleId = `${generatedId}-title`;
    const Title = titleAs;
    const resolvedAlign = align ?? (variant === "banner" ? "center" : "start");
    const centered = resolvedAlign === "center";
    const onBrand = tone === "brand" || variant === "overlay";
    const hasMedia = media !== undefined && media !== null;

    const renderImage = (): ReactNode => {
      if (!hasMedia) return null;
      return isImage(media) ? (
        <Image
          src={media.src}
          alt={media.alt}
          srcSet={media.srcSet}
          sizes={media.sizes ?? (variant === "split" ? "(min-width: 768px) 50vw, 100vw" : "100vw")}
          width={media.width ?? 1600}
          height={media.height ?? 1000}
          ratio="free"
          radius="none"
          fit="cover"
          loading={variant === "overlay" ? "eager" : "lazy"}
          className="size-full"
          frameClassName="size-full"
          imgClassName="absolute inset-0 size-full"
        />
      ) : (
        <div className="size-full [&>img]:size-full [&>img]:object-cover [&>video]:size-full [&>video]:object-cover">
          {media}
        </div>
      );
    };

    const content = (
      <div
        data-slot="promo-showcase-content"
        className={cn(
          "relative z-10 flex min-w-0 flex-col justify-center gap-[var(--ui-promo-showcase-content-gap,1rem)] p-[var(--ui-promo-showcase-padding,clamp(1.5rem,5vw,4rem))]",
          centered ? "items-center text-center" : "items-start",
          variant === "overlay" && "my-auto w-full",
          variant === "banner" && "mx-auto w-full max-w-[var(--ui-promo-showcase-copy-width,56rem)]",
        )}
      >
        {badge !== undefined ? (
          <div
            data-slot="promo-showcase-badge"
            className="max-w-full rounded-[var(--ui-promo-showcase-badge-radius,var(--ui-radius-badge))] bg-[var(--ui-promo-showcase-badge-background,var(--ui-accent))] px-3 py-1.5 text-[var(--ui-promo-showcase-badge-foreground,var(--ui-accent-foreground))] text-[var(--ui-font-size-xs)] font-semibold [overflow-wrap:anywhere]"
          >
            {badge}
          </div>
        ) : null}
        {eyebrow !== undefined ? (
          <p
            data-slot="promo-showcase-eyebrow"
            className={cn(
              "m-0 text-[var(--ui-font-size-xs)] font-semibold uppercase tracking-[0.16em] [overflow-wrap:anywhere]",
              onBrand
                ? "text-[var(--ui-promo-showcase-secondary,var(--ui-primary-foreground))] opacity-85"
                : "text-[var(--ui-muted-foreground)]",
            )}
          >
            {eyebrow}
          </p>
        ) : null}
        {createElement(
          Title,
          {
            id: titleId,
            "data-slot": "promo-showcase-title",
            className:
              "m-0 max-w-[var(--ui-promo-showcase-title-width,18ch)] text-[length:var(--ui-promo-showcase-title-size,clamp(2rem,5vw,4rem))] font-semibold leading-[1.04] tracking-[-0.03em] text-balance [overflow-wrap:anywhere]",
          },
          title,
        )}
        {description !== undefined ? (
          <div
            data-slot="promo-showcase-description"
            className={cn(
              "max-w-[var(--ui-promo-showcase-description-width,54ch)] text-[length:var(--ui-promo-showcase-description-size,var(--ui-font-size-md))] leading-relaxed [overflow-wrap:anywhere] sm:text-[length:var(--ui-promo-showcase-description-size,var(--ui-font-size-lg))]",
              onBrand
                ? "text-[var(--ui-promo-showcase-secondary,var(--ui-primary-foreground))] opacity-90"
                : "text-[var(--ui-muted-foreground)]",
            )}
          >
            {description}
          </div>
        ) : null}
        {offer !== undefined ? (
          <div
            data-slot="promo-showcase-offer"
            className="max-w-full border-l-2 border-[var(--ui-promo-showcase-offer-border,currentColor)] pl-3 text-[length:var(--ui-promo-showcase-offer-size,var(--ui-font-size-lg))] font-semibold leading-snug [overflow-wrap:anywhere]"
          >
            {offer}
          </div>
        ) : null}
        {primaryAction !== undefined || secondaryAction !== undefined ? (
          <Cluster
            data-slot="promo-showcase-actions"
            justify={centered ? "center" : "start"}
            gap="sm"
            className="mt-2 w-full"
          >
            {primaryAction}
            {secondaryAction}
          </Cluster>
        ) : null}
        {legalText !== undefined ? (
          <div
            data-slot="promo-showcase-legal"
            className={cn(
              "max-w-[var(--ui-promo-showcase-legal-width,64ch)] text-[var(--ui-font-size-xs)] leading-relaxed [overflow-wrap:anywhere]",
              onBrand
                ? "text-[var(--ui-promo-showcase-secondary,var(--ui-primary-foreground))] opacity-80"
                : "text-[var(--ui-muted-foreground)]",
            )}
          >
            {legalText}
          </div>
        ) : null}
      </div>
    );

    return (
      <section
        ref={ref}
        data-slot="promo-showcase"
        data-variant={variant}
        data-tone={tone}
        data-align={resolvedAlign}
        data-media-position={hasMedia && variant === "split" ? mediaPosition : undefined}
        aria-labelledby={titleId}
        className={cn(
          promoShowcaseVariants({ variant, tone, align: resolvedAlign }),
          "my-[var(--ui-promo-showcase-spacing,0rem)]",
          variant === "split" && !hasMedia && "md:grid-cols-1",
          variant === "overlay" &&
            "bg-[var(--ui-promo-showcase-overlay-base,var(--ui-foreground))] text-[var(--ui-promo-showcase-overlay-foreground,var(--ui-primary-foreground))] [--ui-ring:var(--ui-promo-showcase-overlay-foreground,var(--ui-primary-foreground))]",
          className,
        )}
        {...props}
      >
        {variant === "overlay" ? (
          <>
            {hasMedia ? (
              <div data-slot="promo-showcase-media" className="absolute inset-0 bg-[var(--ui-muted)]">
                {renderImage()}
              </div>
            ) : null}
            <div
              aria-hidden="true"
              data-slot="promo-showcase-scrim"
              className="absolute inset-0 bg-[var(--ui-promo-showcase-overlay,var(--ui-overlay))]"
            />
            <Container max="wide" gutter="none" className="relative z-10 flex w-full">
              {content}
            </Container>
          </>
        ) : (
          <>
            {content}
            {hasMedia ? (
              <div
                data-slot="promo-showcase-media"
                className={cn(
                  "min-w-0 overflow-hidden bg-[var(--ui-muted)]",
                  variant === "split"
                    ? "aspect-[var(--ui-promo-showcase-media-ratio,4/3)] md:aspect-auto md:min-h-[var(--ui-promo-showcase-split-height,28rem)]"
                    : "aspect-[var(--ui-promo-showcase-media-ratio,21/9)] max-h-[var(--ui-promo-showcase-banner-media-height,32rem)]",
                  variant === "split" && mediaPosition === "start" && "md:order-first",
                )}
              >
                {renderImage()}
              </div>
            ) : null}
          </>
        )}
      </section>
    );
  },
);
PromoShowcase.displayName = "PromoShowcase";

export { promoShowcaseVariants };
