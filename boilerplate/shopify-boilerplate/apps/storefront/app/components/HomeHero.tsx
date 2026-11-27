import { Hero, responsiveSrcSet, shopifyImageUrl } from "@agency/components";
import { useState } from "react";

import type { HomeHeroData } from "~/lib/home-hero";

import { ButtonLink } from "./ui";

export function HomeHero({ hero }: { hero: HomeHeroData }) {
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);
  const image = hero.image && hero.image.url !== failedImageUrl ? hero.image : null;
  const action = (
    <ButtonLink to={hero.to} variant="primary" size="md">
      Shop now
    </ButtonLink>
  );
  const typeStyles =
    "[&_[data-slot=hero-title]]:max-w-2xl [&_[data-slot=hero-title]]:text-[36px] [&_[data-slot=hero-title]]:font-light [&_[data-slot=hero-title]]:leading-[1.25] [&_[data-slot=hero-description]]:text-[18px]";

  if (!image) {
    return (
      <Hero
        variant="minimal"
        tone="transparent"
        titleAs="h1"
        title={hero.heading}
        description={hero.description ?? undefined}
        primaryAction={action}
        className={`text-on-surface py-16 md:py-20 [&>[data-slot=container]]:px-margin! ${typeStyles}`}
      />
    );
  }

  return (
    <Hero
      variant="overlay"
      align="start"
      titleAs="h1"
      title={hero.heading}
      description={hero.description ?? undefined}
      primaryAction={action}
      className={`min-h-hero [&>[data-slot=container]]:items-end [&>[data-slot=container]]:px-margin! [&>[data-slot=container]]:pb-12 [&>[data-slot=hero-scrim]]:bg-[linear-gradient(to_top,rgb(0_0_0/0.8)_0%,rgb(0_0_0/0.4)_60%,transparent_100%)] ${typeStyles}`}
      media={
        <img
          src={shopifyImageUrl(image.url, 1440)}
          srcSet={responsiveSrcSet(image.url)}
          sizes="100vw"
          alt={image.altText ?? ""}
          className="h-full w-full object-cover"
          loading="eager"
          fetchPriority="high"
          ref={(node) => {
            if (node?.complete && node.naturalWidth === 0) setFailedImageUrl(image.url);
          }}
          onError={() => setFailedImageUrl(image.url)}
        />
      }
    />
  );
}
