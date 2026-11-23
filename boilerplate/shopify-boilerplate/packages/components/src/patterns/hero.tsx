import { cva, type VariantProps } from "class-variance-authority";
import {
  createElement,
  forwardRef,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { Image } from "../content";
import { Cluster, Container, Grid, Stack } from "../layouts";
import { cn } from "../lib/cn";

const heroVariants = cva("relative isolate w-full min-w-0 overflow-hidden", {
  variants: {
    variant: {
      split: "py-[var(--ui-hero-padding,var(--ui-section-space))]",
      centered: "py-[var(--ui-hero-padding,var(--ui-section-space))]",
      overlay: "bg-[var(--ui-muted)] py-0",
      minimal: "py-[var(--ui-hero-padding,calc(var(--ui-section-space)*0.75))]",
      compact: "py-[var(--ui-hero-padding,calc(var(--ui-section-space)*0.5))]",
    },
    tone: {
      transparent: "",
      surface: "bg-[var(--ui-background)] text-[var(--ui-foreground)]",
      muted: "bg-[var(--ui-muted)] text-[var(--ui-foreground)]",
      brand:
        "bg-[var(--ui-primary)] text-[var(--ui-primary-foreground)] [--ui-ring:var(--ui-primary-foreground)]",
    },
  },
  defaultVariants: { variant: "split", tone: "transparent" },
});

export type HeroVariant = NonNullable<VariantProps<typeof heroVariants>["variant"]>;
export type HeroTone = NonNullable<VariantProps<typeof heroVariants>["tone"]>;
export type HeroAlign = "start" | "center";
export type HeroMediaPosition = "start" | "end";
export type HeroHeadingTag = "h1" | "h2" | "h3" | "p" | "div";

export interface HeroMediaImage {
  src: string;
  alt: string;
  srcSet?: string;
  sizes?: string;
  width?: number;
  height?: number;
}

/** A structured image or any caller-rendered media (video, canvas, figure). */
export type HeroMedia = HeroMediaImage | ReactNode;

export interface HeroProps
  extends Omit<HTMLAttributes<HTMLElement>, "title" | "align"> {
  variant?: HeroVariant;
  align?: HeroAlign;
  tone?: HeroTone;
  /** Only affects the `split` variant. DOM order stays content-first. */
  mediaPosition?: HeroMediaPosition;
  eyebrow?: ReactNode;
  title: ReactNode;
  /** Defaults to `h1`; override when the hero is not the page's only h1. */
  titleAs?: HeroHeadingTag;
  description?: ReactNode;
  /** Expects a real `Button` or `Link`; the pattern never fakes an action. */
  primaryAction?: ReactNode;
  /** Expects a real `Button` or `Link`. */
  secondaryAction?: ReactNode;
  media?: HeroMedia;
  badges?: ReactNode;
}

const TITLE_SIZE: Record<HeroVariant, string> = {
  split: "text-[length:var(--ui-hero-title-size,var(--ui-hero-title-size-split,clamp(2rem,4.4vw,3.5rem)))]",
  centered: "text-[length:var(--ui-hero-title-size,var(--ui-hero-title-size-centered,clamp(2.25rem,5vw,3.75rem)))]",
  overlay: "text-[length:var(--ui-hero-title-size,var(--ui-hero-title-size-overlay,clamp(2.25rem,5vw,4rem)))]",
  minimal: "text-[length:var(--ui-hero-title-size,var(--ui-hero-title-size-minimal,clamp(1.75rem,4vw,3rem)))]",
  compact: "text-[length:var(--ui-hero-title-size,var(--ui-hero-title-size-compact,clamp(1.5rem,3.5vw,2.25rem)))]",
};

function isImageMedia(media: HeroMedia | undefined): media is HeroMediaImage {
  return (
    typeof media === "object" &&
    media !== null &&
    "src" in media &&
    typeof (media as { src?: unknown }).src === "string"
  );
}

const MUTED_ON_BRAND =
  "text-[color-mix(in_oklab,var(--ui-primary-foreground)_82%,transparent)]";

export const Hero = forwardRef<HTMLElement, HeroProps>(
  (
    {
      className,
      variant = "split",
      align,
      tone = "transparent",
      mediaPosition = "end",
      eyebrow,
      title,
      titleAs = "h1",
      description,
      primaryAction,
      secondaryAction,
      media,
      badges,
      ...props
    },
    ref,
  ) => {
    const resolvedAlign: HeroAlign =
      align ?? (variant === "centered" ? "center" : "start");
    const isCentered = resolvedAlign === "center";
    const onBrand = tone === "brand" || variant === "overlay";
    const Heading = titleAs;

    const content = (
      <Stack
        data-slot="hero-content"
        gap={variant === "compact" ? "sm" : "md"}
        align={isCentered ? "center" : "start"}
        className={cn("w-full min-w-0", isCentered && "items-center text-center")}
      >
        {eyebrow !== undefined ? (
          <p
            data-slot="hero-eyebrow"
            className={cn(
              "m-0 text-[var(--ui-font-size-xs)] font-semibold uppercase tracking-[0.16em]",
              onBrand ? MUTED_ON_BRAND : "text-[var(--ui-muted-foreground)]",
            )}
          >
            {eyebrow}
          </p>
        ) : null}

        {createElement(
          Heading,
          {
            "data-slot": "hero-title",
            className: cn(
              "m-0 max-w-[var(--ui-hero-title-width,18ch)] [font-weight:var(--ui-hero-title-weight,var(--ui-font-weight-semibold))] [line-height:var(--ui-hero-title-leading,1.05)] tracking-[var(--ui-hero-title-tracking,-0.02em)] [font-family:var(--ui-hero-title-font,var(--ui-font-heading))] text-balance",
              TITLE_SIZE[variant],
              isCentered && "mx-auto",
            ),
          },
          title,
        )}

        {description !== undefined ? (
          <p
            data-slot="hero-description"
            className={cn(
              "m-0 max-w-[var(--ui-hero-description-width,52ch)] text-[length:var(--ui-hero-description-size,var(--ui-font-size-md))] [line-height:var(--ui-hero-description-leading,1.625)] sm:text-[length:var(--ui-hero-description-size,var(--ui-font-size-lg))]",
              onBrand ? MUTED_ON_BRAND : "text-[var(--ui-muted-foreground)]",
              isCentered && "mx-auto",
            )}
          >
            {description}
          </p>
        ) : null}

        {badges !== undefined ? (
          <Cluster
            data-slot="hero-badges"
            gap="xs"
            justify={isCentered ? "center" : "start"}
            className="w-full"
          >
            {badges}
          </Cluster>
        ) : null}

        {primaryAction !== undefined || secondaryAction !== undefined ? (
          <Cluster
            data-slot="hero-actions"
            gap="sm"
            justify={isCentered ? "center" : "start"}
            className="w-full pt-2"
          >
            {primaryAction}
            {secondaryAction}
          </Cluster>
        ) : null}
      </Stack>
    );

    const renderMedia = (frameClassName: string): ReactNode => {
      if (media === undefined || media === null) return null;

      return (
        <div
          data-slot="hero-media"
          data-position={mediaPosition}
          className={cn(
            "relative min-w-0 overflow-hidden rounded-[var(--ui-hero-media-radius,var(--ui-radius-xl))] bg-[var(--ui-muted)]",
            frameClassName,
          )}
        >
          {isImageMedia(media) ? (
            <Image
              src={media.src}
              alt={media.alt}
              srcSet={media.srcSet}
              sizes={media.sizes}
              width={media.width}
              height={media.height}
              ratio="free"
              radius="none"
              fit="cover"
              loading="eager"
              className="h-full w-full"
              imgClassName="absolute inset-0 size-full"
              frameClassName="h-full w-full"
            />
          ) : (
            <div className="h-full w-full [&>img]:h-full [&>img]:w-full [&>img]:object-cover [&>video]:h-full [&>video]:w-full [&>video]:object-cover">
              {media}
            </div>
          )}
        </div>
      );
    };

    const overlayLayer =
      variant === "overlay" ? (
        <>
          <div
            data-slot="hero-media"
            data-position="background"
            className="absolute inset-0 bg-[var(--ui-muted)] [&>img]:h-full [&>img]:w-full [&>img]:object-cover [&>video]:h-full [&>video]:w-full [&>video]:object-cover"
          >
            {isImageMedia(media) ? (
              <Image
                src={media.src}
                alt={media.alt}
                srcSet={media.srcSet}
                sizes={media.sizes}
                width={media.width}
                height={media.height}
                ratio="free"
                radius="none"
                fit="cover"
                loading="eager"
                className="h-full w-full"
                imgClassName="absolute inset-0 size-full"
              frameClassName="h-full w-full"
              />
            ) : (
              media
            )}
          </div>
          <div
            aria-hidden="true"
            data-slot="hero-scrim"
            className="absolute inset-0 bg-[var(--ui-hero-overlay,var(--ui-overlay))]"
          />
        </>
      ) : null;

    let layout: ReactNode;

    if (variant === "overlay") {
      layout = (
        <>
          {overlayLayer}
          <Container
            max="wide"
            className="relative z-10 flex min-h-[var(--ui-hero-min-height,clamp(22rem,50vw,38rem))] items-center py-[var(--ui-hero-padding,var(--ui-section-space))]"
          >
            <div
              className={cn(
                "w-full min-w-0 text-[var(--ui-primary-foreground)] [--ui-ring:var(--ui-primary-foreground)]",
                isCentered && "mx-auto max-w-3xl",
              )}
            >
              {content}
            </div>
          </Container>
        </>
      );
    } else if (variant === "split") {
      layout =
        media !== undefined && media !== null ? (
          <Container max="wide">
            <Grid columns={2} gap="lg" className="items-center gap-[var(--ui-hero-gap,var(--ui-grid-gap))]">
              <div className="min-w-0">{content}</div>
              <div
                className={cn(
                  "min-w-0",
                  mediaPosition === "start" && "sm:order-first",
                )}
              >
                {renderMedia(
                  "aspect-[var(--ui-hero-media-ratio,4/3)] w-full sm:aspect-[var(--ui-hero-media-ratio,16/10)] lg:aspect-[var(--ui-hero-media-ratio,4/5)]",
                )}
              </div>
            </Grid>
          </Container>
        ) : (
          <Container max="content">
            <div className="min-w-0">{content}</div>
          </Container>
        );
    } else if (variant === "compact") {
      layout = (
        <Container max="wide">
          {media !== undefined && media !== null ? (
            <Grid columns={2} gap="md" className="items-center gap-[var(--ui-hero-gap,var(--ui-grid-gap))]">
              <div className="min-w-0">{content}</div>
              <div className="min-w-0">
                {renderMedia("aspect-[var(--ui-hero-media-ratio,16/9)] w-full sm:max-w-sm sm:justify-self-end")}
              </div>
            </Grid>
          ) : (
            <div className="min-w-0">{content}</div>
          )}
        </Container>
      );
    } else {
      // Centered and minimal share a stacked, content-first reading order.
      layout = (
        <Container max="content">
          <div className={cn("min-w-0", isCentered && "mx-auto max-w-3xl")}>
            {content}
          </div>
          {media !== undefined && media !== null
            ? renderMedia(
                variant === "centered"
                  ? "mx-auto mt-10 aspect-[var(--ui-hero-media-ratio,16/9)] w-full max-w-4xl"
                  : "mt-8 aspect-[var(--ui-hero-media-ratio,16/9)] w-full max-w-3xl",
              )
            : null}
        </Container>
      );
    }

    return (
      <section
        ref={ref}
        data-slot="hero"
        data-variant={variant}
        data-tone={tone}
        data-align={resolvedAlign}
        data-media-position={mediaPosition}
        className={cn(heroVariants({ variant, tone }), className)}
        {...props}
      >
        {layout}
      </section>
    );
  },
);
Hero.displayName = "Hero";

export { heroVariants };
