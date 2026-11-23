import { cva, type VariantProps } from "class-variance-authority";
import {
  createElement,
  forwardRef,
  useId,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { Image } from "../content";
import { Container } from "../layouts";
import { cn } from "../lib/cn";

const newsletterVariants = cva("min-w-0", {
  variants: {
    variant: {
      inline: "",
      split: "",
      card: "",
    },
    tone: {
      transparent: "",
      surface: "bg-[var(--ui-background)] text-[var(--ui-foreground)]",
      muted: "bg-[var(--ui-muted)] text-[var(--ui-foreground)]",
      brand:
        "bg-[var(--ui-primary)] text-[var(--ui-primary-foreground)] [--ui-ring:var(--ui-primary-foreground)]",
    },
  },
  defaultVariants: { variant: "inline", tone: "transparent" },
});

export type NewsletterVariant = NonNullable<
  VariantProps<typeof newsletterVariants>["variant"]
>;
export type NewsletterTone = NonNullable<VariantProps<typeof newsletterVariants>["tone"]>;
export type NewsletterHeadingTag = "h2" | "h3" | "h4";

export interface NewsletterMediaImage {
  src: string;
  alt: string;
  srcSet?: string;
  sizes?: string;
  width?: number;
  height?: number;
}

export type NewsletterMedia = NewsletterMediaImage | ReactNode;

export interface NewsletterProps
  extends Omit<HTMLAttributes<HTMLElement>, "title" | "form"> {
  variant?: NewsletterVariant;
  tone?: NewsletterTone;
  title: ReactNode;
  titleAs?: NewsletterHeadingTag;
  description?: ReactNode;
  media?: NewsletterMedia;
  /** Caller-owned form, including its fields, labels, endpoint and status UI. */
  form: ReactNode;
  /** Caller-reviewed privacy copy or links. */
  privacy?: ReactNode;
}

function isImage(media: NewsletterMedia | undefined): media is NewsletterMediaImage {
  return (
    typeof media === "object" &&
    media !== null &&
    "src" in media &&
    typeof (media as { src?: unknown }).src === "string"
  );
}

export const Newsletter = forwardRef<HTMLElement, NewsletterProps>(
  (
    {
      className,
      variant = "inline",
      tone = "transparent",
      title,
      titleAs = "h2",
      description,
      media,
      form,
      privacy,
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const titleId = `${generatedId}-title`;
    const Title = titleAs;
    const onBrand = tone === "brand" && variant !== "card";

    const mediaContent =
      media !== undefined && media !== null ? (
        <div
          data-slot="newsletter-media"
          className={cn(
            "min-w-0 overflow-hidden rounded-[var(--ui-newsletter-media-radius,var(--ui-radius-lg))] bg-[var(--ui-muted)]",
            variant === "split"
              ? "aspect-[var(--ui-newsletter-media-ratio,4/3)] md:aspect-auto md:min-h-full"
              : "aspect-[var(--ui-newsletter-media-ratio,16/9)]",
          )}
        >
          {isImage(media) ? (
            <Image
              src={media.src}
              alt={media.alt}
              srcSet={media.srcSet}
              sizes={media.sizes ?? (variant === "split" ? "(min-width: 768px) 40vw, 100vw" : "100vw")}
              width={media.width ?? 1200}
              height={media.height ?? 900}
              ratio="free"
              radius="none"
              fit="cover"
              loading="lazy"
              className="size-full"
              frameClassName="size-full"
              imgClassName="absolute inset-0 size-full"
            />
          ) : (
            <div className="size-full [&>img]:size-full [&>img]:object-cover [&>video]:size-full [&>video]:object-cover">
              {media}
            </div>
          )}
        </div>
      ) : null;

    const copyAndForm = (
      <div
        data-slot="newsletter-content"
        className="flex min-w-0 flex-col justify-center gap-[var(--ui-newsletter-content-gap,1.25rem)]"
      >
        <div className="min-w-0">
          {createElement(
            Title,
            {
              id: titleId,
              "data-slot": "newsletter-title",
              className:
                "m-0 text-[length:var(--ui-newsletter-title-size,clamp(1.5rem,3vw,2.25rem))] font-semibold leading-tight tracking-[-0.02em] text-balance [overflow-wrap:anywhere]",
            },
            title,
          )}
          {description !== undefined ? (
            <p
              data-slot="newsletter-description"
              className={cn(
                "m-0 mt-3 max-w-[var(--ui-newsletter-copy-width,52ch)] text-[var(--ui-font-size-md)] leading-relaxed [overflow-wrap:anywhere]",
                onBrand
                  ? "text-[color-mix(in_oklab,var(--ui-primary-foreground)_84%,transparent)]"
                  : "text-[var(--ui-muted-foreground)]",
              )}
            >
              {description}
            </p>
          ) : null}
        </div>
        <div data-slot="newsletter-form" className="min-w-0 [&_form]:min-w-0">
          {form}
        </div>
        {privacy !== undefined ? (
          <div
            data-slot="newsletter-privacy"
            className={cn(
              "max-w-[var(--ui-newsletter-copy-width,52ch)] text-[var(--ui-font-size-xs)] leading-relaxed [overflow-wrap:anywhere]",
              onBrand
                ? "text-[color-mix(in_oklab,var(--ui-primary-foreground)_78%,transparent)]"
                : "text-[var(--ui-muted-foreground)]",
            )}
          >
            {privacy}
          </div>
        ) : null}
      </div>
    );

    return (
      <section
        ref={ref}
        data-slot="newsletter"
        data-variant={variant}
        data-tone={tone}
        aria-labelledby={titleId}
        className={cn(
          newsletterVariants({ variant, tone }),
          "py-[var(--ui-newsletter-spacing,var(--ui-section-space))]",
          className,
        )}
        {...props}
      >
        <Container max="wide">
          <div
            data-slot="newsletter-layout"
            className={cn(
              "min-w-0 gap-[var(--ui-newsletter-gap,2rem)]",
              variant === "inline" &&
                "grid items-center lg:grid-cols-[minmax(0,1fr)_minmax(18rem,0.8fr)]",
              variant === "split" &&
                cn("grid md:items-stretch", mediaContent === null ? "md:grid-cols-1" : "md:grid-cols-2"),
              variant === "card" &&
                "mx-auto max-w-[var(--ui-newsletter-card-width,48rem)] rounded-[var(--ui-newsletter-radius,var(--ui-radius-card))] border border-[var(--ui-border)] bg-[var(--ui-card)] p-[var(--ui-newsletter-card-padding,clamp(1.25rem,4vw,2.5rem))] text-[var(--ui-card-foreground)] shadow-[var(--ui-shadow-md)]",
              variant === "card" && mediaContent !== null && "grid",
            )}
          >
            {mediaContent}
            {copyAndForm}
          </div>
        </Container>
      </section>
    );
  },
);
Newsletter.displayName = "Newsletter";

export { newsletterVariants };
