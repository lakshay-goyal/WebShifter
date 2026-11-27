import { createElement, type CSSProperties, type HTMLAttributes, type ReactNode } from "react";
import { cn } from "../lib/cn";

export type DisplayHeadingTag = "h1" | "h2" | "h3" | "p";
export type DisplayHeadingSize = "lg" | "xl" | "2xl" | "mega";

const SIZES: Record<DisplayHeadingSize, string> = {
  lg: "clamp(2.25rem, 5vw, 3.75rem)",
  xl: "clamp(2.75rem, 7vw, 5.5rem)",
  "2xl": "clamp(3.25rem, 10vw, 8rem)",
  mega: "clamp(4rem, 16vw, 13rem)",
};

export interface DisplayHeadingProps extends HTMLAttributes<HTMLHeadingElement> {
  as?: DisplayHeadingTag;
  size?: DisplayHeadingSize;
  /** Outlined letterforms (text-stroke) filled with transparent ink. */
  outline?: boolean;
  /** Pull the following content up under the heading for an overlap. */
  overlap?: boolean;
  uppercase?: boolean;
  /** Line-height and tracking tuned for tight poster setting. */
  tight?: boolean;
  /** Optional second line set in outline for a two-tone headline. */
  outlineLine?: ReactNode;
  children: ReactNode;
}

/**
 * Oversized display type in the store's display face (`--font-heading`).
 * Keeps a real heading element and readable text; outline styles fall back
 * to solid ink where text-stroke is unsupported.
 */
export function DisplayHeading({
  as = "h2",
  size = "xl",
  outline = false,
  overlap = false,
  uppercase = false,
  tight = true,
  outlineLine,
  className,
  style,
  children,
  ...props
}: DisplayHeadingProps) {
  return createElement(
    as,
    {
      "data-slot": "display-heading",
      "data-size": size,
      className: cn(
        "m-0 max-w-full font-bold [font-family:var(--ui-font-heading)] [overflow-wrap:anywhere] [text-wrap:balance]",
        tight ? "leading-[0.92] tracking-[-0.02em]" : "leading-[1.05]",
        uppercase && "uppercase",
        outline && "ui-display-outline",
        overlap && "relative z-[2] -mb-[0.35em]",
        className,
      ),
      style: { fontSize: SIZES[size], ...style } as CSSProperties,
      ...props,
    },
    children,
    outlineLine ? (
      <span className="ui-display-outline block" data-slot="display-heading-outline">
        {outlineLine}
      </span>
    ) : null,
  );
}
