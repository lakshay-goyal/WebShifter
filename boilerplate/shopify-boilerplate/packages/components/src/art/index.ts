/**
 * Art-direction primitives for bold, industry-specific storefronts: organic
 * section edges, product-in-scene composites, oversized display type,
 * stickers and motifs. All decorative layers are aria-hidden, static by
 * default, and any motion stops under `prefers-reduced-motion`.
 */
export { ShapeDivider } from "./shape-divider";
export type {
  ShapeDividerPosition,
  ShapeDividerProps,
  ShapeDividerShape,
  ShapeDividerSize,
} from "./shape-divider";

export { Motif, Sticker } from "./sticker";
export type {
  MotifName,
  MotifProps,
  StickerProps,
  StickerShape,
  StickerSize,
  StickerTone,
} from "./sticker";

export { DisplayHeading } from "./display-heading";
export type {
  DisplayHeadingProps,
  DisplayHeadingSize,
  DisplayHeadingTag,
} from "./display-heading";

export { LayeredMedia } from "./layered-media";
export type { LayeredMediaImage, LayeredMediaProps } from "./layered-media";

export {
  RESPONSIVE_WIDTHS,
  responsiveSrcSet,
  shopifyImageUrl,
} from "../lib/responsive-image";
