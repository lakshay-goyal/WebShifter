import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import { cn } from "../lib/cn";
import { responsiveSrcSet, shopifyImageUrl } from "../lib/responsive-image";

export interface LayeredMediaImage {
  src: string;
  /** Required: describe the product. Use "" only for a purely decorative layer. */
  alt: string;
  width?: number | null;
  height?: number | null;
}

export interface LayeredMediaProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  /** Transparent product cutout composited over the field. */
  product: LayeredMediaImage;
  /** Any CSS background for the colour field (colour, gradient or var()). */
  field?: string;
  /** Optional scene photograph behind the cutout (decorative). */
  scene?: { src: string; width?: number | null };
  /** Oversized word set behind the product; decorative and hidden from AT. */
  backdropText?: string;
  /** Rounded, organic or square field. */
  shape?: "rounded" | "blob" | "square" | "arch";
  /** Gentle idle float on the product; disabled under reduced motion. */
  float?: boolean;
  /** LCP image: eager, high fetch priority. Otherwise lazy. */
  priority?: boolean;
  /** `sizes` for the product image; defaults to half the viewport on desktop. */
  sizes?: string;
  aspectRatio?: string;
  /** Stickers or motifs positioned by the caller inside the frame. */
  children?: ReactNode;
}

const SHAPES: Record<NonNullable<LayeredMediaProps["shape"]>, string> = {
  rounded: "rounded-[calc(var(--ui-radius-card)*3)]",
  blob: "[border-radius:58%_42%_48%_52%/52%_46%_54%_48%]",
  square: "rounded-none",
  arch: "rounded-t-[999px] rounded-b-[var(--ui-radius-card)]",
};

/**
 * Product composited into a scene: colour field (or scene photo), optional
 * oversized type behind, and the product cutout on top with a soft ground
 * shadow. Mirrors the bold DTC references (can over a juice splash, bottle on
 * a colour block) without any fixed copy.
 */
export function LayeredMedia({
  product,
  field = "var(--ui-subtle)",
  scene,
  backdropText,
  shape = "rounded",
  float = false,
  priority = false,
  sizes = "(min-width: 768px) 50vw, 100vw",
  aspectRatio = "4 / 5",
  className,
  style,
  children,
  ...props
}: LayeredMediaProps) {
  const srcSet = responsiveSrcSet(product.src, { intrinsicWidth: product.width });
  return (
    <div
      data-slot="layered-media"
      className={cn("relative isolate w-full overflow-hidden [container-type:inline-size]", SHAPES[shape], className)}
      style={{ background: field, aspectRatio, ...style } as CSSProperties}
      {...props}
    >
      {scene ? (
        <img
          aria-hidden="true"
          alt=""
          data-slot="layered-media-scene"
          src={shopifyImageUrl(scene.src, 1440)}
          srcSet={responsiveSrcSet(scene.src, { intrinsicWidth: scene.width })}
          sizes={sizes}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          className="absolute inset-0 -z-10 size-full object-cover"
        />
      ) : null}
      {backdropText ? (
        <span
          aria-hidden="true"
          data-slot="layered-media-backdrop"
          className="pointer-events-none absolute inset-x-0 top-1/2 -z-[1] -translate-y-1/2 select-none whitespace-nowrap text-center font-bold uppercase leading-none tracking-[-0.03em] opacity-90 [font-family:var(--ui-font-heading)] [font-size:clamp(3rem,24cqw,16rem)]"
          style={{ color: "color-mix(in oklab, currentColor 35%, transparent)" }}
        >
          {backdropText}
        </span>
      ) : null}
      <span
        aria-hidden="true"
        className="absolute bottom-[8%] left-1/2 -z-[1] h-[6%] w-[46%] -translate-x-1/2 rounded-[50%] bg-black/25 blur-xl"
      />
      <img
        data-slot="layered-media-product"
        src={shopifyImageUrl(product.src, 1080)}
        srcSet={srcSet}
        sizes={sizes}
        alt={product.alt}
        width={product.width ?? undefined}
        height={product.height ?? undefined}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        decoding={priority ? "sync" : "async"}
        className={cn(
          "absolute inset-[6%] m-auto h-[88%] w-[88%] object-contain drop-shadow-[0_24px_32px_rgb(0_0_0/0.22)]",
          float && "ui-motif-float",
        )}
      />
      {children ? (
        <div data-slot="layered-media-decorations" className="pointer-events-none absolute inset-0 z-[2] [&>*]:pointer-events-auto">
          {children}
        </div>
      ) : null}
    </div>
  );
}
