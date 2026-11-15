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

const editorialStoryVariants = cva("min-w-0", {
  variants: {
    variant: {
      alternating: "",
      stacked: "",
      editorial: "",
    },
    tone: {
      transparent: "",
      surface: "bg-[var(--ui-background)] text-[var(--ui-foreground)]",
      muted: "bg-[var(--ui-subtle)] text-[var(--ui-foreground)]",
      brand:
        "bg-[var(--ui-primary)] text-[var(--ui-primary-foreground)] [--ui-ring:var(--ui-primary-foreground)]",
    },
    spacing: {
      sm: "py-8",
      md: "py-[var(--ui-editorial-story-spacing,var(--ui-section-space))]",
      lg: "py-[var(--ui-editorial-story-spacing,5rem)] lg:py-[var(--ui-editorial-story-spacing,7rem)]",
    },
    align: {
      start: "",
      center: "",
    },
  },
  defaultVariants: {
    variant: "alternating",
    tone: "transparent",
    spacing: "md",
    align: "start",
  },
});

export type EditorialStoryVariant = NonNullable<
  VariantProps<typeof editorialStoryVariants>["variant"]
>;
export type EditorialStoryTone = NonNullable<
  VariantProps<typeof editorialStoryVariants>["tone"]
>;
export type EditorialStorySpacing = NonNullable<
  VariantProps<typeof editorialStoryVariants>["spacing"]
>;
export type EditorialStoryAlign = NonNullable<
  VariantProps<typeof editorialStoryVariants>["align"]
>;
export type EditorialStoryHeadingTag = "h2" | "h3" | "h4";
export type EditorialStoryMediaPosition = "start" | "end";

export interface EditorialStoryMediaImage {
  src: string;
  alt: string;
  srcSet?: string;
  sizes?: string;
  width?: number;
  height?: number;
}

export type EditorialStoryMedia = EditorialStoryMediaImage | ReactNode;

export interface EditorialStoryBlock {
  id?: string;
  media?: EditorialStoryMedia;
  eyebrow?: ReactNode;
  title: ReactNode;
  body?: ReactNode;
  /** A real link or button supplied by the caller. */
  action?: ReactNode;
  /** Overrides the variant's normal media side without changing DOM reading order. */
  mediaPosition?: EditorialStoryMediaPosition;
}

export interface EditorialStoryProps
  extends Omit<HTMLAttributes<HTMLElement>, "title" | "align"> {
  variant?: EditorialStoryVariant;
  blocks: readonly EditorialStoryBlock[];
  heading?: ReactNode;
  headingAs?: EditorialStoryHeadingTag;
  description?: ReactNode;
  /** Block titles default one level below the section heading, otherwise h2. */
  blockTitleAs?: EditorialStoryHeadingTag;
  tone?: EditorialStoryTone;
  spacing?: EditorialStorySpacing;
  align?: EditorialStoryAlign;
}

function isImage(media: EditorialStoryMedia | undefined): media is EditorialStoryMediaImage {
  return (
    typeof media === "object" &&
    media !== null &&
    "src" in media &&
    typeof (media as { src?: unknown }).src === "string"
  );
}

export const EditorialStory = forwardRef<HTMLElement, EditorialStoryProps>(
  (
    {
      className,
      variant = "alternating",
      blocks,
      heading,
      headingAs = "h2",
      description,
      blockTitleAs,
      tone = "transparent",
      spacing = "md",
      align = "start",
      "aria-labelledby": ariaLabelledBy,
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const headingId = heading !== undefined ? `${generatedId}-heading` : undefined;
    const Heading = headingAs;
    const BlockHeading =
      blockTitleAs ??
      (heading === undefined ? "h2" : headingAs === "h2" ? "h3" : headingAs === "h3" ? "h4" : "h5");
    const centered = align === "center";
    const onBrand = tone === "brand";

    return (
      <section
        ref={ref}
        data-slot="editorial-story"
        data-variant={variant}
        data-tone={tone}
        data-spacing={spacing}
        data-align={align}
        data-state={blocks.length === 0 ? "empty" : "ready"}
        aria-labelledby={ariaLabelledBy ?? headingId}
        className={cn(editorialStoryVariants({ variant, tone, spacing, align }), className)}
        {...props}
      >
        <Container max="wide">
          {heading !== undefined || description !== undefined ? (
            <div
              data-slot="editorial-story-header"
              className={cn(
                "mb-[var(--ui-editorial-story-header-gap,3rem)] max-w-[var(--ui-editorial-story-header-width,48rem)]",
                centered && "mx-auto text-center",
              )}
            >
              {heading !== undefined
                ? createElement(
                    Heading,
                    {
                      id: headingId,
                      "data-slot": "editorial-story-heading",
                      className:
                        "m-0 text-[length:var(--ui-editorial-story-heading-size,clamp(1.75rem,4vw,3rem))] font-semibold leading-tight tracking-[-0.025em] text-balance [overflow-wrap:anywhere]",
                    },
                    heading,
                  )
                : null}
              {description !== undefined ? (
                <p
                  data-slot="editorial-story-description"
                  className={cn(
                    "m-0 mt-4 max-w-prose text-[var(--ui-font-size-md)] leading-relaxed [overflow-wrap:anywhere]",
                    centered && "mx-auto",
                    onBrand
                      ? "text-[color-mix(in_oklab,var(--ui-primary-foreground)_84%,transparent)]"
                      : "text-[var(--ui-muted-foreground)]",
                  )}
                >
                  {description}
                </p>
              ) : null}
            </div>
          ) : null}

          <div
            data-slot="editorial-story-blocks"
            className={cn(
              "grid min-w-0 gap-[var(--ui-editorial-story-block-gap,clamp(3rem,8vw,6rem))]",
              variant === "stacked" &&
                "mx-auto max-w-[var(--ui-editorial-story-stacked-width,52rem)]",
            )}
          >
            {blocks.map((block, index) => {
              const alternate = variant === "alternating" && index % 2 === 1;
              const editorialReverse = variant === "editorial" && index % 2 === 1;
              const mediaPosition =
                block.mediaPosition ?? (alternate || editorialReverse ? "start" : "end");
              const mediaFirst = mediaPosition === "start";
              const hasMedia = block.media !== undefined && block.media !== null;

              return (
                <article
                  key={block.id ?? index}
                  data-slot="editorial-story-block"
                  data-media-position={hasMedia ? mediaPosition : undefined}
                  className={cn(
                    "grid min-w-0 items-center gap-[var(--ui-editorial-story-media-gap,clamp(1.5rem,4vw,3rem))]",
                    hasMedia && variant === "alternating" && "md:grid-cols-2",
                    hasMedia &&
                      variant === "editorial" &&
                      "md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]",
                  )}
                >
                  <div
                    data-slot="editorial-story-content"
                    className={cn(
                      "flex min-w-0 flex-col gap-[var(--ui-editorial-story-copy-gap,1rem)]",
                      centered ? "items-center text-center" : "items-start",
                      variant === "stacked" && !hasMedia && "mx-auto w-full max-w-prose",
                    )}
                  >
                    {block.eyebrow !== undefined ? (
                      <p
                        data-slot="editorial-story-eyebrow"
                        className={cn(
                          "m-0 text-[var(--ui-font-size-xs)] font-semibold uppercase tracking-[0.16em] [overflow-wrap:anywhere]",
                          onBrand
                            ? "text-[color-mix(in_oklab,var(--ui-primary-foreground)_82%,transparent)]"
                            : "text-[var(--ui-muted-foreground)]",
                        )}
                      >
                        {block.eyebrow}
                      </p>
                    ) : null}
                    {createElement(
                      BlockHeading,
                      {
                        "data-slot": "editorial-story-title",
                        className:
                          "m-0 max-w-[var(--ui-editorial-story-title-width,22ch)] text-[length:var(--ui-editorial-story-title-size,clamp(1.5rem,3vw,2.5rem))] font-semibold leading-[1.12] tracking-[-0.02em] text-balance [overflow-wrap:anywhere]",
                      },
                      block.title,
                    )}
                    {block.body !== undefined ? (
                      <div
                        data-slot="editorial-story-body"
                        className={cn(
                          "max-w-[var(--ui-editorial-story-body-width,58ch)] text-[length:var(--ui-editorial-story-body-size,var(--ui-font-size-md))] leading-relaxed [overflow-wrap:anywhere]",
                          onBrand
                            ? "text-[color-mix(in_oklab,var(--ui-primary-foreground)_86%,transparent)]"
                            : "text-[var(--ui-muted-foreground)]",
                        )}
                      >
                        {block.body}
                      </div>
                    ) : null}
                    {block.action !== undefined ? (
                      <div data-slot="editorial-story-action" className="mt-1 max-w-full">
                        {block.action}
                      </div>
                    ) : null}
                  </div>

                  {hasMedia ? (
                    <div
                      data-slot="editorial-story-media"
                      className={cn(
                        "min-w-0 overflow-hidden rounded-[var(--ui-editorial-story-media-radius,var(--ui-radius-xl))] bg-[var(--ui-muted)]",
                        variant === "stacked"
                          ? "aspect-[var(--ui-editorial-story-media-ratio,16/9)]"
                          : "aspect-[var(--ui-editorial-story-media-ratio,4/3)]",
                        mediaFirst && variant !== "stacked" && "md:order-first",
                      )}
                    >
                      {isImage(block.media) ? (
                        <Image
                          src={block.media.src}
                          alt={block.media.alt}
                          srcSet={block.media.srcSet}
                          sizes={
                            block.media.sizes ??
                            (variant === "stacked"
                              ? "(min-width: 1024px) 52rem, 100vw"
                              : "(min-width: 768px) 50vw, 100vw")
                          }
                          width={block.media.width ?? 1200}
                          height={block.media.height ?? 900}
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
                          {block.media}
                        </div>
                      )}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        </Container>
      </section>
    );
  },
);
EditorialStory.displayName = "EditorialStory";

export { editorialStoryVariants };
