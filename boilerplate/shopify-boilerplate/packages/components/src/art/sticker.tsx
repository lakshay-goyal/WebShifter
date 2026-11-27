import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import { cn } from "../lib/cn";

export type StickerShape = "burst" | "circle" | "pill" | "tag";
export type StickerTone = "brand" | "contrast" | "surface" | "accent";
export type StickerSize = "sm" | "md" | "lg";
export type MotifName = "star" | "burst" | "squiggle" | "circle" | "leaf" | "sparkle" | "arrow";

const TONE: Record<StickerTone, string> = {
  brand: "bg-[var(--ui-primary)] text-[var(--ui-primary-foreground)]",
  contrast: "bg-[var(--ui-foreground)] text-[var(--ui-background)]",
  surface: "bg-[var(--ui-background)] text-[var(--ui-foreground)] ring-2 ring-[var(--ui-foreground)]",
  accent: "bg-[var(--ui-accent)] text-[var(--ui-accent-foreground)]",
};

const SIZE: Record<StickerShape, Record<StickerSize, string>> = {
  burst: { sm: "size-20 text-[0.625rem]", md: "size-28 text-xs", lg: "size-36 text-sm" },
  circle: { sm: "size-16 text-[0.625rem]", md: "size-24 text-xs", lg: "size-32 text-sm" },
  pill: { sm: "px-3 py-1 text-[0.625rem]", md: "px-4 py-1.5 text-xs", lg: "px-5 py-2 text-sm" },
  tag: { sm: "px-3 py-1 text-[0.625rem]", md: "px-4 py-1.5 text-xs", lg: "px-5 py-2 text-sm" },
};

/** 16-point burst; clip-path keeps the label as real, selectable text. */
const BURST_CLIP =
  "polygon(50% 0%,61% 11%,75% 6%,79% 21%,94% 25%,89% 39%,100% 50%,89% 61%,94% 75%,79% 79%,75% 94%,61% 89%,50% 100%,39% 89%,25% 94%,21% 79%,6% 75%,11% 61%,0% 50%,11% 39%,6% 25%,21% 21%,25% 6%,39% 11%)";

export interface StickerProps extends HTMLAttributes<HTMLSpanElement> {
  children: ReactNode;
  shape?: StickerShape;
  tone?: StickerTone;
  size?: StickerSize;
  /** Degrees; keep within ±45 so text stays readable. */
  rotate?: number;
  /** Gentle idle wobble. Only runs when the visitor allows motion. */
  animated?: boolean;
}

/**
 * Rotated badge or stat chip ("Limited edition", "0 g sugar"). The label is
 * real text for assistive technology. Callers must only pass supported facts:
 * ratings, review counts and urgency belong to data components, not stickers.
 */
export function Sticker({
  children,
  shape = "burst",
  tone = "accent",
  size = "md",
  rotate = -8,
  animated = false,
  className,
  style,
  ...props
}: StickerProps) {
  const round = shape === "burst" || shape === "circle";
  return (
    <span
      data-slot="sticker"
      data-shape={shape}
      className={cn(
        "inline-flex select-none items-center justify-center text-center font-bold uppercase leading-tight tracking-[0.04em] [font-family:var(--ui-font-heading)]",
        round ? "rounded-full p-3" : shape === "pill" ? "rounded-full" : "rounded-[var(--ui-radius-sm)]",
        TONE[tone],
        SIZE[shape][size],
        animated && "ui-sticker-wobble",
        className,
      )}
      style={{
        rotate: `${Math.max(-45, Math.min(45, rotate))}deg`,
        clipPath: shape === "burst" ? BURST_CLIP : undefined,
        ...style,
      } as CSSProperties}
      {...props}
    >
      <span className="max-w-[9ch] [overflow-wrap:anywhere]">{children}</span>
    </span>
  );
}

const MOTIFS: Record<MotifName, ReactNode> = {
  star: <path d="M50 4l13 31 33 3-25 22 8 33-29-18-29 18 8-33L4 38l33-3z" />,
  burst: (
    <path d="M50 0l9 20 19-12-2 22 22-3-12 19 20 9-20 9 12 19-22-3 2 22-19-12-9 20-9-20-19 12 2-22-22 3 12-19L0 50l20-9L8 22l22 3-2-22 19 12z" />
  ),
  squiggle: (
    <path
      d="M4 60c12-24 24-24 32 0s20 24 32 0 20-24 28 0"
      fill="none"
      stroke="currentColor"
      strokeWidth="9"
      strokeLinecap="round"
    />
  ),
  circle: <circle cx="50" cy="50" r="44" />,
  leaf: <path d="M90 10C40 10 10 40 10 90c50 0 80-30 80-80zM10 90l45-45" />,
  sparkle: <path d="M50 0c4 30 16 42 50 50-34 8-46 20-50 50-4-30-16-42-50-50 34-8 46-20 50-50z" />,
  arrow: (
    <path
      d="M10 70c20-40 50-50 78-30M70 22l18 18-24 8"
      fill="none"
      stroke="currentColor"
      strokeWidth="8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
};

export interface MotifProps extends Omit<HTMLAttributes<HTMLSpanElement>, "children"> {
  name: MotifName;
  size?: StickerSize;
  rotate?: number;
  /** Any CSS colour; defaults to the current text colour. */
  color?: string;
  animated?: boolean;
}

/** Purely decorative brand motif rendered as inline SVG (hidden from AT). */
export function Motif({ name, size = "md", rotate = 0, color, animated = false, className, style, ...props }: MotifProps) {
  return (
    <span
      aria-hidden="true"
      data-slot="motif"
      data-motif={name}
      className={cn(
        "inline-block",
        size === "sm" ? "size-8" : size === "md" ? "size-14" : "size-24",
        animated && "ui-motif-float",
        className,
      )}
      style={{ rotate: `${rotate}deg`, color, ...style } as CSSProperties}
      {...props}
    >
      <svg viewBox="0 0 100 100" focusable="false" className="block size-full" fill="currentColor">
        {MOTIFS[name]}
      </svg>
    </span>
  );
}
