import {
  MediaGallery,
  type MediaGalleryRatio,
  type MediaGalleryVariant,
} from "@agency/components";
import type { ReactNode } from "react";

export interface ProductGalleryImage {
  src: string;
  alt: string;
  width?: number;
  height?: number;
}

export interface ProductGallerySectionProps {
  images: readonly ProductGalleryImage[];
  variant?: MediaGalleryVariant;
  ratio?: MediaGalleryRatio;
  previousLabel?: string;
  nextLabel?: string;
  thumbnailsLabel?: string;
  emptyState?: ReactNode;
  className?: string;
}

/**
 * Product media adapter around the shared `MediaGallery` pattern. Variant,
 * ratio, labels and empty state are all configurable per client.
 */
export function ProductGallerySection({
  images,
  variant = "thumbnails-bottom",
  ratio = "product",
  previousLabel,
  nextLabel,
  thumbnailsLabel,
  emptyState,
  className,
}: ProductGallerySectionProps) {
  return (
    <div data-slot="product-gallery-section" className={className}>
      <MediaGallery
        variant={variant}
        ratio={ratio}
        media={images.map((image) => ({
          type: "image" as const,
          src: image.src,
          alt: image.alt,
          width: image.width,
          height: image.height,
        }))}
        previousLabel={previousLabel}
        nextLabel={nextLabel}
        thumbnailsLabel={thumbnailsLabel}
        emptyState={emptyState}
      />
    </div>
  );
}
