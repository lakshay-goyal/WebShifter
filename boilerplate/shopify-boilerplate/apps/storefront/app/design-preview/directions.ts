import type { CSSProperties } from "react";

/**
 * Concept directions rendered as switchable variants of `/design-preview`
 * (`?direction=<id>&page=home|pdp`). `ecom-concept` replaces the starter entry
 * with THREE client directions, each naming its signature system; the owner
 * picks one and the pick is recorded in `context/design/concept.json` with a
 * human approval. The chosen direction is then promoted into the real theme
 * (tokens.css, signature components) and the losing variants are deleted.
 *
 * `tokens` override real theme custom properties inside the preview only, so a
 * direction is expressed with the same components and token names the
 * storefront uses. `className` hooks a direction-scoped stylesheet or signature
 * component variant. Keep values in tokens/CSS, not in shopper-facing markup.
 */
export const SIGNATURE_AXES = [
  "display_face",
  "palette_roles",
  "shape_language",
  "motif",
  "card_treatment",
  "hero_scene",
  "imagery_treatment",
] as const;

export type SignatureAxis = (typeof SIGNATURE_AXES)[number];

export interface DesignDirection {
  id: string;
  name: string;
  summary: string;
  signature: Record<Exclude<SignatureAxis, "palette_roles">, string> & {
    palette_roles: Record<string, string>;
  };
  tokens: Record<`--${string}`, string>;
  className?: string;
}

/** Boilerplate starter only. It is NOT a client direction and cannot pass concept validation. */
export const DESIGN_DIRECTIONS: readonly DesignDirection[] = [
  {
    id: "starter",
    name: "Boilerplate starter (replace)",
    summary:
      "Unmodified boilerplate tokens and components. ecom-concept replaces this with three client directions.",
    signature: {
      display_face: "Boilerplate default",
      palette_roles: {
        canvas: "var(--color-canvas)",
        ink: "var(--color-on-surface)",
        action: "var(--color-primary)",
      },
      shape_language: "Boilerplate default",
      motif: "None",
      card_treatment: "Boilerplate ProductCard",
      hero_scene: "Boilerplate HeroSection",
      imagery_treatment: "Sample placeholders",
    },
    tokens: {},
  },
];

export function resolveDirection(
  id: string | null | undefined,
  directions: readonly DesignDirection[] = DESIGN_DIRECTIONS,
): DesignDirection {
  return directions.find((direction) => direction.id === id) ?? directions[0]!;
}

export function directionStyle(direction: DesignDirection): CSSProperties {
  return direction.tokens as CSSProperties;
}
