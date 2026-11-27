import {
  Hero,
  type HeroAlign,
  type HeroMediaPosition,
  type HeroTone,
  type HeroVariant,
  responsiveSrcSet,
  shopifyImageUrl,
} from "@agency/components";
import { useState, type ReactNode } from "react";

import type { SectionAction } from "./section-intro";
import { SectionActionLink } from "./section-intro";

export interface HeroImage {
  url: string;
  altText?: string | null;
  width?: number | null;
  height?: number | null;
}

export interface HeroSectionProps {
  id?: string;
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  image?: HeroImage | null;
  actions?: readonly SectionAction[];
  badges?: ReactNode;
  variant?: HeroVariant;
  tone?: HeroTone;
  align?: HeroAlign;
  mediaPosition?: HeroMediaPosition;
  titleAs?: "h1" | "h2" | "h3";
  priority?: boolean;
  className?: string;
}

/**
 * Config-driven hero. It keeps the same data contract as a homepage hero but
 * lets each client choose split/overlay/minimal, tone, alignment and actions.
 */
export function HeroSection({
  id,
  eyebrow,
  title,
  description,
  image,
  actions = [],
  badges,
  variant = "split",
  tone = "transparent",
  align = "start",
  mediaPosition = "end",
  titleAs = "h1",
  priority = true,
  className,
}: HeroSectionProps) {
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
  const usableImage = image && image.url !== failedImageUrl ? image : null;

  const primary = actions[0];
  const secondary = actions[1];
  const primaryAction = primary ? (
    <SectionActionLink action={{ ...primary, variant: primary.variant ?? "primary" }} />
  ) : undefined;
  const secondaryAction = secondary ? (
    <SectionActionLink action={{ ...secondary, variant: secondary.variant ?? "outline" }} />
  ) : undefined;

  return (
    <Hero
      id={id}
      variant={variant}
      tone={tone}
      align={align}
      mediaPosition={mediaPosition}
      titleAs={titleAs}
      eyebrow={eyebrow}
      title={title}
      description={description}
      primaryAction={primaryAction}
      secondaryAction={secondaryAction}
      badges={badges}
      className={className}
      media={
        usableImage ? (
          <img
            src={shopifyImageUrl(usableImage.url, 1440)}
            srcSet={responsiveSrcSet(usableImage.url, { intrinsicWidth: usableImage.width })}
            sizes={variant === "split" ? "(min-width: 768px) 50vw, 100vw" : "100vw"}
            width={usableImage.width ?? undefined}
            height={usableImage.height ?? undefined}
            alt={usableImage.altText ?? ""}
            className="h-full w-full object-cover"
            decoding={priority ? "sync" : "async"}
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : "auto"}
            ref={(node) => {
              if (node?.complete && node.naturalWidth === 0) {
                setFailedImageUrl(usableImage.url);
              }
            }}
            onError={() => setFailedImageUrl(usableImage.url)}
          />
        ) : undefined
      }
    />
  );
}
