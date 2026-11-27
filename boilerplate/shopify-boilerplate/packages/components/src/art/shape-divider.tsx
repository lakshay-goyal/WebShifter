import type { CSSProperties, HTMLAttributes } from "react";
import { cn } from "../lib/cn";

export type ShapeDividerShape = "none" | "wave" | "drip" | "blob" | "zigzag" | "curve";
export type ShapeDividerPosition = "top" | "bottom";
export type ShapeDividerSize = "sm" | "md" | "lg";

/**
 * Paths are drawn in a 1440×120 box with the filled area at the bottom, so a
 * bottom divider paints the NEXT section's colour up into this one and a top
 * divider (flipped) paints the PREVIOUS section's colour down.
 */
const PATHS: Record<Exclude<ShapeDividerShape, "none">, string> = {
  wave: "M0 64c120-34 240-51 360-34s240 68 360 68 240-51 360-68 240 17 360 34v56H0z",
  drip:
    "M0 40h120c22 0 22 52 44 52s22-52 44-52h236c18 0 18 70 36 70s18-70 36-70h300c26 0 26 44 52 44s26-44 52-44h312c20 0 20 62 40 62s20-62 40-62h128v80H0z",
  blob: "M0 78c96-46 214-70 330-50 130 22 190 78 344 70 160-8 230-86 388-82 148 4 236 56 378 44v60H0z",
  zigzag:
    "M0 120V70l60-40 60 40 60-40 60 40 60-40 60 40 60-40 60 40 60-40 60 40 60-40 60 40 60-40 60 40 60-40 60 40 60-40 60 40 60-40 60 40 60-40 60 40 60-40 60 40v50z",
  curve: "M0 120V96C360 20 1080 20 1440 96v24z",
};

const HEIGHTS: Record<ShapeDividerSize, string> = {
  sm: "clamp(1.5rem, 3vw, 2.5rem)",
  md: "clamp(2.5rem, 5vw, 4.5rem)",
  lg: "clamp(3.5rem, 8vw, 7rem)",
};

export interface ShapeDividerProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  shape: ShapeDividerShape;
  position?: ShapeDividerPosition;
  /** Paint for the shape: the adjacent section's background (any CSS colour). */
  fill: string;
  size?: ShapeDividerSize;
  /** Mirror horizontally for variety between consecutive dividers. */
  flip?: boolean;
}

/**
 * Decorative organic edge between two sections. Always hidden from assistive
 * technology and static (no motion), so it is safe under reduced motion.
 */
export function ShapeDivider({
  shape,
  position = "bottom",
  fill,
  size = "md",
  flip = false,
  className,
  style,
  ...props
}: ShapeDividerProps) {
  if (shape === "none") return null;
  const transform = [position === "top" ? "scaleY(-1)" : "", flip ? "scaleX(-1)" : ""]
    .filter(Boolean)
    .join(" ");
  return (
    <div
      aria-hidden="true"
      data-slot="shape-divider"
      data-shape={shape}
      data-position={position}
      className={cn(
        "pointer-events-none absolute inset-x-0 z-[1] overflow-hidden leading-[0]",
        position === "top" ? "top-0" : "bottom-0",
        className,
      )}
      style={{ height: HEIGHTS[size], ...style } as CSSProperties}
      {...props}
    >
      <svg
        viewBox="0 0 1440 120"
        preserveAspectRatio="none"
        focusable="false"
        className="block h-full w-full"
        style={{ transform: transform || undefined, fill }}
      >
        <path d={PATHS[shape]} />
      </svg>
    </div>
  );
}
