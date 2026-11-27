import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, useEffect, useState, type ImgHTMLAttributes, type ReactNode } from "react";
import { cn } from "../lib/cn";
import { responsiveSrcSet } from "../lib/responsive-image";

const imageFrameVariants = cva(
  "group relative block w-full overflow-hidden bg-[var(--ui-muted)]",
  {
    variants: {
      ratio: {
        product: "aspect-[4/5]",
        square: "aspect-square",
        portrait: "aspect-[3/4]",
        wide: "aspect-video",
        video: "aspect-video",
        free: "",
      },
      radius: {
        none: "rounded-none",
        sm: "rounded-[var(--ui-radius-sm)]",
        md: "rounded-[var(--ui-radius-md)]",
        lg: "rounded-[var(--ui-radius-lg)]",
      },
    },
    defaultVariants: { ratio: "product", radius: "lg" },
  },
);

const imageAssetVariants = cva("", {
  variants: {
    fit: {
      cover: "object-cover",
      contain: "object-contain",
    },
  },
  defaultVariants: { fit: "cover" },
});

export interface ImageProps
  extends Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "alt">,
    VariantProps<typeof imageFrameVariants> {
  src: string;
  alt: string;
  fit?: "cover" | "contain";
  /** Any valid CSS `object-position` value. */
  position?: string;
  zoom?: boolean;
  /** Rendered over the image, for example a badge or gradient. */
  children?: ReactNode;
  /** Optional caption below the reserved frame. */
  caption?: ReactNode;
  /** Fallback panel shown when the file fails to load. */
  fallback?: ReactNode;
  frameClassName?: string;
  imgClassName?: string;
  /**
   * Shopify CDN images get a width-descriptor `srcset` automatically (capped
   * at the intrinsic `width`). Pass `sizes` to match the rendered column; set
   * `responsive={false}` or an explicit `srcSet` to opt out.
   */
  responsive?: boolean;
  /** LCP image: eager loading and high fetch priority. */
  priority?: boolean;
}

export const Image = forwardRef<HTMLElement, ImageProps>(
  (
    {
      className,
      frameClassName,
      imgClassName,
      src,
      alt,
      ratio,
      fit,
      radius,
      position = "center",
      zoom = false,
      caption,
      fallback,
      children,
      onError,
      responsive = true,
      priority = false,
      srcSet,
      sizes,
      loading,
      fetchPriority,
      ...props
    },
    ref,
  ) => {
    const [failed, setFailed] = useState(false);
    const isFree = ratio === "free";
    const intrinsicWidth = typeof props.width === "number" ? props.width : Number(props.width) || undefined;
    const resolvedSrcSet = srcSet ?? (responsive ? responsiveSrcSet(src, { intrinsicWidth }) : undefined);

    useEffect(() => {
      setFailed(false);
    }, [src]);

    return (
      <figure
        ref={ref}
        data-slot="image"
        data-ratio={ratio ?? "product"}
        data-fit={fit ?? "cover"}
        data-radius={radius ?? "lg"}
        data-zoom={zoom ? "true" : undefined}
        className={cn("m-0 min-w-0", className)}
      >
        <div
          data-slot="image-frame"
          className={cn(imageFrameVariants({ ratio, radius }), frameClassName)}
        >
          {failed && fallback ? (
            <div
              aria-hidden={alt === "" ? true : undefined}
              data-slot="image-fallback"
              className={cn(
                "flex size-full items-center justify-center text-[var(--ui-muted-foreground)]",
                isFree && "min-h-32",
              )}
            >
              {fallback}
            </div>
          ) : (
            <img
              src={src}
              srcSet={resolvedSrcSet}
              sizes={resolvedSrcSet ? (sizes ?? "100vw") : sizes}
              loading={loading ?? (priority ? "eager" : "lazy")}
              fetchPriority={fetchPriority ?? (priority ? "high" : undefined)}
              decoding="async"
              alt={alt}
              data-slot="image-asset"
              data-state={failed ? "error" : "loaded"}
              style={{ objectPosition: position }}
              onError={(event) => {
                setFailed(true);
                onError?.(event);
              }}
              className={cn(
                isFree ? "block h-auto w-full" : "absolute inset-0 size-full",
                imageAssetVariants({ fit }),
                zoom &&
                  "transition-transform duration-[var(--ui-duration)] group-hover:scale-[1.06] group-focus-within:scale-[1.06] motion-reduce:transform-none",
                imgClassName,
              )}
              {...props}
            />
          )}
          {children ? (
            <div data-slot="image-overlay" className="absolute inset-0">
              {children}
            </div>
          ) : null}
        </div>
        {caption ? (
          <figcaption
            data-slot="image-caption"
            className="mt-2 text-[var(--ui-font-size-sm)] text-[var(--ui-muted-foreground)]"
          >
            {caption}
          </figcaption>
        ) : null}
      </figure>
    );
  },
);
Image.displayName = "Image";

export { imageFrameVariants, imageAssetVariants };
