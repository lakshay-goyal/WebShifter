import {
  Motif,
  ShapeDivider,
  Sticker,
  responsiveSrcSet,
  shopifyImageUrl,
  type StickerShape,
} from "@agency/components";
import {
  MIN_IMAGE_OVERLAY,
  readableForeground,
  type HomeLayoutSection,
  type SectionDecoration,
} from "@agency/commerce-core";
import type { CSSProperties, ReactNode } from "react";

/**
 * Art-direction frame for one home section: background layer (tone, colour
 * block, image or gradient), organic top/bottom edges painted in the
 * neighbouring section's colour, and positioned stickers/motifs. Content stays
 * in normal flow; every decorative layer is aria-hidden except sticker text,
 * which is a real (merchant-supplied, validated) label.
 */

const TONE_FILL: Record<NonNullable<HomeLayoutSection["tone"]>, string> = {
  transparent: "var(--color-canvas)",
  surface: "var(--ui-background)",
  muted: "var(--ui-subtle)",
  brand: "var(--ui-primary)",
  contrast: "var(--ui-primary)",
};

/** The colour a neighbouring divider should paint to blend into this section. */
export function sectionEdgeFill(
  section: HomeLayoutSection | undefined,
  edge: "top" | "bottom",
): string {
  if (!section) return "var(--color-canvas)";
  const background = section.background;
  if (!background) return TONE_FILL[section.tone ?? "transparent"];
  switch (background.kind) {
    case "tone":
      return TONE_FILL[background.tone];
    case "color-block":
      return background.color;
    case "gradient":
      return edge === "top" ? background.from : background.to;
    case "image":
      return "var(--color-canvas)";
  }
}

function foregroundStyle(color: string): CSSProperties {
  return {
    color,
    "--ui-foreground": color,
    "--ui-card-foreground": color,
    "--ui-muted-foreground": `color-mix(in oklab, ${color} 78%, transparent)`,
    "--color-on-surface": color,
    "--color-on-surface-secondary": `color-mix(in oklab, ${color} 78%, transparent)`,
  } as CSSProperties;
}

function backgroundStyle(section: HomeLayoutSection): CSSProperties | undefined {
  const background = section.background;
  if (!background || background.kind === "tone") return undefined;
  if (background.kind === "color-block") {
    return {
      background: background.color,
      ...foregroundStyle(background.foreground ?? readableForeground(background.color)),
    };
  }
  if (background.kind === "gradient") {
    return {
      background: `linear-gradient(${background.angle ?? 160}deg, ${background.from}, ${background.to})`,
      ...foregroundStyle(background.foreground ?? readableForeground(background.from)),
    };
  }
  return foregroundStyle(background.foreground ?? "#ffffff");
}

const POSITION: Record<SectionDecoration["position"], string> = {
  "top-start": "top-[6%] start-[3%]",
  "top-center": "top-[4%] start-1/2 -translate-x-1/2",
  "top-end": "top-[6%] end-[3%]",
  "center-start": "top-1/2 start-[2%] -translate-y-1/2",
  "center-end": "top-1/2 end-[2%] -translate-y-1/2",
  "bottom-start": "bottom-[6%] start-[3%]",
  "bottom-center": "bottom-[4%] start-1/2 -translate-x-1/2",
  "bottom-end": "bottom-[6%] end-[3%]",
};

function Decoration({ decoration }: { decoration: SectionDecoration }) {
  const rotate = decoration.rotate ?? (decoration.kind === "sticker" ? -10 : 0);
  const shape: StickerShape = decoration.kind === "badge" ? "pill" : "burst";
  let content: ReactNode;
  if (decoration.image) {
    content = (
      <img
        src={shopifyImageUrl(decoration.image, 320)}
        srcSet={responsiveSrcSet(decoration.image, { widths: [160, 320, 480] })}
        sizes="10rem"
        alt={decoration.imageAlt ?? ""}
        aria-hidden={decoration.imageAlt ? undefined : true}
        loading="lazy"
        decoding="async"
        className={decoration.size === "lg" ? "w-40" : decoration.size === "sm" ? "w-16" : "w-24"}
        style={{ rotate: `${rotate}deg` }}
      />
    );
  } else if (decoration.kind === "motif" && decoration.motif) {
    content = (
      <Motif
        name={decoration.motif}
        size={decoration.size}
        rotate={rotate}
        color={decoration.tone === "accent" ? "var(--ui-accent)" : decoration.tone === "brand" ? "var(--ui-primary)" : undefined}
        animated
      />
    );
  } else {
    content = (
      <Sticker shape={shape} tone={decoration.tone ?? "accent"} size={decoration.size} rotate={rotate}>
        {decoration.text}
      </Sticker>
    );
  }
  return (
    <div
      data-slot="section-decoration"
      data-kind={decoration.kind}
      className={`pointer-events-none absolute z-[3] max-md:scale-75 ${POSITION[decoration.position]}`}
    >
      {content}
    </div>
  );
}

export interface SectionArtProps {
  section: HomeLayoutSection;
  previous?: HomeLayoutSection;
  next?: HomeLayoutSection;
  /** First section on the page: its background image is the LCP candidate. */
  priority?: boolean;
  children: ReactNode;
}

/** True when the section needs the art frame at all; plain sections render unwrapped. */
export function hasSectionArt(section: HomeLayoutSection): boolean {
  return Boolean(
    (section.background && section.background.kind !== "tone") ||
      (section.divider?.top && section.divider.top !== "none") ||
      (section.divider?.bottom && section.divider.bottom !== "none") ||
      section.decorations?.length,
  );
}

export function SectionArt({ section, previous, next, priority = false, children }: SectionArtProps) {
  if (!hasSectionArt(section)) return <>{children}</>;
  const background = section.background;
  const top = section.divider?.top && section.divider.top !== "none" ? section.divider.top : undefined;
  const bottom = section.divider?.bottom && section.divider.bottom !== "none" ? section.divider.bottom : undefined;
  return (
    <div
      data-section-art={section.id}
      data-background={background?.kind}
      className={`relative isolate overflow-hidden ${top ? "pt-[clamp(2.5rem,5vw,4.5rem)]" : ""} ${bottom ? "pb-[clamp(2.5rem,5vw,4.5rem)]" : ""}`}
      style={backgroundStyle(section)}
    >
      {background?.kind === "image" ? (
        <>
          <img
            aria-hidden={background.imageAlt ? undefined : true}
            alt={background.imageAlt ?? ""}
            src={shopifyImageUrl(background.image, 1440)}
            srcSet={responsiveSrcSet(background.image)}
            sizes="100vw"
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : undefined}
            decoding="async"
            className="absolute inset-0 -z-10 size-full object-cover"
          />
          <span
            aria-hidden="true"
            className="absolute inset-0 -z-10 bg-black"
            style={{ opacity: Math.max(background.overlay ?? MIN_IMAGE_OVERLAY, MIN_IMAGE_OVERLAY) / 100 }}
          />
        </>
      ) : null}
      {top ? <ShapeDivider shape={top} position="top" fill={sectionEdgeFill(previous, "bottom")} /> : null}
      <div className="relative z-[2]">{children}</div>
      {bottom ? (
        <ShapeDivider shape={bottom} position="bottom" fill={sectionEdgeFill(next, "top")} flip />
      ) : null}
      {section.decorations?.map((decoration, index) => (
        <Decoration key={decoration.id ?? index} decoration={decoration} />
      ))}
    </div>
  );
}
