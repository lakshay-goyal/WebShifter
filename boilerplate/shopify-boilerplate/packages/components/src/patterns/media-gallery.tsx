import { cva } from "class-variance-authority";
import {
  forwardRef,
  useRef,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Badge, Image } from "../content";
import { EmptyState } from "../feedback";
import { ChevronLeft, ChevronRight, Package } from "../icons";
import { cn } from "../lib/cn";
import { useControllableState } from "../lib/use-controllable-state";

export type MediaGalleryVariant =
  | "thumbnails-start"
  | "thumbnails-bottom"
  | "carousel"
  | "stacked";
export type MediaGalleryRatio = "product" | "square" | "portrait" | "wide";

export interface MediaGalleryCaptionTrack {
  src: string;
  srcLang: string;
  label: string;
  kind?: "captions" | "subtitles" | "descriptions" | "chapters" | "metadata";
  default?: boolean;
}

interface MediaGalleryBase {
  src: string;
  /** Meaningful alternative text. Use an empty string only for decorative media. */
  alt: string;
  poster?: string;
  caption?: ReactNode;
  width?: number;
  height?: number;
  srcSet?: string;
  sizes?: string;
  /** Explicit thumbnail name. Falls back to the alt text. */
  thumbnailLabel?: string;
}

export interface MediaGalleryImage extends MediaGalleryBase {
  type: "image";
}

export interface MediaGalleryVideo extends MediaGalleryBase {
  type: "video";
  captions?: MediaGalleryCaptionTrack[];
}

export type MediaGalleryMedia = MediaGalleryImage | MediaGalleryVideo;

export interface MediaGalleryProps extends HTMLAttributes<HTMLDivElement> {
  variant?: MediaGalleryVariant;
  media: MediaGalleryMedia[];
  selectedIndex?: number;
  defaultIndex?: number;
  onSelectedIndexChange?: (index: number) => void;
  ratio?: MediaGalleryRatio;
  previousLabel?: string;
  nextLabel?: string;
  thumbnailsLabel?: string;
  emptyState?: ReactNode;
}

const ratioClass: Record<MediaGalleryRatio, string> = {
  product: "aspect-[4/5]",
  square: "aspect-square",
  portrait: "aspect-[3/4]",
  wide: "aspect-video",
};

const thumbVariants = cva(
  "relative aspect-square size-14 shrink-0 overflow-hidden rounded-[var(--ui-radius-button)] border bg-[var(--ui-muted)] p-0 transition-colors ui-focus-ring sm:size-16",
  {
    variants: {
      selected: {
        true: "border-[var(--ui-primary)] ring-2 ring-[var(--ui-primary)] ring-offset-2 ring-offset-[var(--ui-background)]",
        false: "border-[var(--ui-border)] hover:border-[var(--ui-border-strong)]",
      },
    },
    defaultVariants: { selected: false },
  },
);

export const MediaGallery = forwardRef<HTMLDivElement, MediaGalleryProps>(
  (
    {
      className,
      variant = "thumbnails-bottom",
      media,
      selectedIndex,
      defaultIndex,
      onSelectedIndexChange,
      ratio = "product",
      previousLabel = "Previous media",
      nextLabel = "Next media",
      thumbnailsLabel = "Product media",
      emptyState,
      ...props
    },
    ref,
  ) => {
    const thumbRefs = useRef<Array<HTMLButtonElement | null>>([]);
    const [selected, setSelected] = useControllableState<number>({
      prop: selectedIndex,
      defaultProp: defaultIndex ?? 0,
      onChange: onSelectedIndexChange,
    });

    const rawIndex = Number.isFinite(selected) ? selected : 0;
    const activeIndex =
      media.length > 0
        ? Math.min(Math.max(rawIndex, 0), media.length - 1)
        : 0;
    const activeMedia = media[activeIndex];

    const goTo = (index: number) => {
      if (media.length === 0) return;
      const next = ((index % media.length) + media.length) % media.length;
      setSelected(next);
    };

    const handleThumbKeyDown = (
      event: KeyboardEvent<HTMLButtonElement>,
      index: number,
    ) => {
      if (media.length < 2) return;
      let next: number | null = null;
      if (event.key === "ArrowRight" || event.key === "ArrowDown") {
        next = (index + 1) % media.length;
      } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
        next = (index - 1 + media.length) % media.length;
      } else if (event.key === "Home") {
        next = 0;
      } else if (event.key === "End") {
        next = media.length - 1;
      }
      if (next === null) return;
      event.preventDefault();
      goTo(next);
      thumbRefs.current[next]?.focus();
    };

    const renderImage = (
      item: MediaGalleryImage,
      index: number,
      eager: boolean,
    ) => (
      <Image
        data-slot="media-gallery-image"
        src={item.src}
        srcSet={item.srcSet}
        sizes={item.sizes}
        alt={item.alt}
        width={item.width}
        height={item.height}
        ratio={ratio}
        fit="cover"
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        className="m-0 min-w-0"
        data-index={index}
        fallback={
          <span className="flex size-full items-center justify-center text-[var(--ui-muted-foreground)]">
            <Package className="size-8" aria-hidden="true" />
          </span>
        }
      />
    );

    const renderVideo = (
      item: MediaGalleryVideo,
      index: number,
      eager: boolean,
    ) => (
      <div
        data-slot="media-gallery-video"
        data-index={index}
        className={cn(
          "relative w-full overflow-hidden rounded-[var(--ui-radius-lg)] bg-[var(--ui-muted)]",
          ratioClass[ratio],
        )}
      >
        <video
          data-slot="media-gallery-video-element"
          className="absolute inset-0 size-full object-contain"
          controls
          playsInline
          preload={eager ? "metadata" : "none"}
          poster={item.poster}
          width={item.width}
          height={item.height}
          aria-label={item.alt || "Product video"}
        >
          <source src={item.src} />
          {item.captions?.map((track, trackIndex) => (
            <track
              key={`${track.src}-${trackIndex}`}
              kind={track.kind ?? "captions"}
              src={track.src}
              srcLang={track.srcLang}
              label={track.label}
              default={track.default}
            />
          ))}
        </video>
      </div>
    );

    const renderMedia = (
      item: MediaGalleryMedia,
      index: number,
      eager: boolean,
    ) =>
      item.type === "image" ? renderImage(item, index, eager) : renderVideo(item, index, eager);

    const renderCaption = (item: MediaGalleryMedia) =>
      item.caption ? (
        <p
          data-slot="media-gallery-caption"
          className="m-0 text-sm text-[var(--ui-muted-foreground)] [overflow-wrap:anywhere]"
        >
          {item.caption}
        </p>
      ) : null;

    const renderThumbnails = (orientation: "start" | "bottom") => (
      <div
        data-slot="media-gallery-thumbnails"
        data-orientation={orientation}
        role="group"
        aria-label={thumbnailsLabel}
        className={cn(
          "flex gap-2 overflow-x-auto pb-1",
          orientation === "start" && "sm:flex-col sm:overflow-visible",
        )}
      >
        {media.map((item, index) => {
          const active = index === activeIndex;
          const label =
            item.thumbnailLabel ??
            (item.type === "video"
              ? `Video ${index + 1}${item.alt ? `: ${item.alt}` : ""}`
              : item.alt || `View ${index + 1}`);
          const poster = item.type === "video" ? item.poster : item.src;
          return (
            <button
              key={`${item.src}-${index}`}
              ref={(node) => {
                thumbRefs.current[index] = node;
              }}
              type="button"
              data-slot="media-gallery-thumbnail"
              data-selected={active ? "true" : undefined}
              data-type={item.type}
              aria-label={label}
              aria-current={active ? "true" : undefined}
              aria-pressed={active}
              tabIndex={active ? 0 : -1}
              className={cn(thumbVariants({ selected: active }))}
              onClick={() => goTo(index)}
              onKeyDown={(event) => handleThumbKeyDown(event, index)}
            >
              {poster ? (
                <img
                  src={poster}
                  srcSet={item.type === "image" ? item.srcSet : undefined}
                  sizes={item.type === "image" ? item.sizes : undefined}
                  alt=""
                  aria-hidden="true"
                  loading="lazy"
                  decoding="async"
                  className="absolute inset-0 size-full object-cover"
                />
              ) : null}
              {item.type === "video" ? (
                <Badge
                  variant="solid"
                  tone="neutral"
                  size="xs"
                  className="absolute bottom-1 start-1"
                >
                  Video
                </Badge>
              ) : null}
            </button>
          );
        })}
      </div>
    );

    const renderActive = () =>
      activeMedia ? (
        <div data-slot="media-gallery-active" className="flex min-w-0 flex-col gap-2">
          {renderMedia(activeMedia, activeIndex, true)}
          {renderCaption(activeMedia)}
        </div>
      ) : null;

    const rootProps = {
      ref,
      role: "region",
      "aria-label": thumbnailsLabel,
      "data-slot": "media-gallery",
      "data-variant": variant,
      "data-selected-index": activeIndex,
      ...props,
    } as const;

    if (media.length === 0) {
      return (
        <div
          {...rootProps}
          className={cn("min-w-0", className)}
        >
          {emptyState ?? (
            <EmptyState
              variant="panel"
              title="No media available"
              titleAs="h3"
            />
          )}
        </div>
      );
    }

    if (variant === "stacked") {
      return (
        <div
          {...rootProps}
          className={cn("flex min-w-0 flex-col gap-5", className)}
        >
          {media.map((item, index) => (
            <div
              key={`${item.src}-${index}`}
              data-slot="media-gallery-item"
              data-current={index === activeIndex ? "true" : undefined}
              aria-current={index === activeIndex ? "true" : undefined}
              className="flex min-w-0 flex-col gap-2"
            >
              {renderMedia(item, index, index === 0)}
              {renderCaption(item)}
            </div>
          ))}
        </div>
      );
    }

    if (variant === "carousel") {
      return (
        <div
          {...rootProps}
          className={cn("flex min-w-0 flex-col gap-3", className)}
        >
          <div data-slot="media-gallery-carousel" className="relative min-w-0">
            {renderActive()}
            {media.length > 1 ? (
              <>
                <button
                  type="button"
                  data-slot="media-gallery-previous"
                  aria-label={previousLabel}
                  className="absolute start-2 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-[var(--ui-radius-full)] border border-[var(--ui-border)] bg-[var(--ui-card)] text-[var(--ui-foreground)] shadow-[var(--ui-shadow-sm)] transition-colors hover:bg-[var(--ui-muted)] ui-focus-ring"
                  onClick={() => goTo(activeIndex - 1)}
                >
                  <ChevronLeft className="size-5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  data-slot="media-gallery-next"
                  aria-label={nextLabel}
                  className="absolute end-2 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-[var(--ui-radius-full)] border border-[var(--ui-border)] bg-[var(--ui-card)] text-[var(--ui-foreground)] shadow-[var(--ui-shadow-sm)] transition-colors hover:bg-[var(--ui-muted)] ui-focus-ring"
                  onClick={() => goTo(activeIndex + 1)}
                >
                  <ChevronRight className="size-5" aria-hidden="true" />
                </button>
              </>
            ) : null}
          </div>

          {media.length > 1 ? (
            <div
              data-slot="media-gallery-dots"
              role="group"
              aria-label={thumbnailsLabel}
              className="flex flex-wrap items-center justify-center gap-1"
            >
              {media.map((item, index) => {
                const active = index === activeIndex;
                return (
                  <button
                    key={`${item.src}-${index}`}
                    type="button"
                    data-slot="media-gallery-dot"
                    data-selected={active ? "true" : undefined}
                    aria-label={
                      item.thumbnailLabel ?? `Show media ${index + 1}`
                    }
                    aria-current={active ? "true" : undefined}
                    aria-pressed={active}
                    className="inline-flex size-11 items-center justify-center rounded-[var(--ui-radius-full)] ui-focus-ring"
                    onClick={() => goTo(index)}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "block size-2 rounded-[var(--ui-radius-full)] transition-colors",
                        active
                          ? "bg-[var(--ui-primary)]"
                          : "bg-[var(--ui-border-strong)]",
                      )}
                    />
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      );
    }

    if (variant === "thumbnails-start") {
      return (
        <div
          {...rootProps}
          className={cn(
            "flex min-w-0 flex-col gap-3 sm:grid sm:grid-cols-[5rem_minmax(0,1fr)] sm:items-start",
            className,
          )}
        >
          <div className="order-2 min-w-0 sm:order-1">
            {renderThumbnails("start")}
          </div>
          <div className="order-1 min-w-0 sm:order-2">{renderActive()}</div>
        </div>
      );
    }

    return (
      <div
        {...rootProps}
        className={cn("flex min-w-0 flex-col gap-3", className)}
      >
        <div className="min-w-0">{renderActive()}</div>
        {renderThumbnails("bottom")}
      </div>
    );
  },
);

MediaGallery.displayName = "MediaGallery";
