import {
  Button,
  CollectionGrid,
  Container,
  EditorialStory,
  Faq,
  FeatureGrid,
  Field,
  LogoCloud,
  Marquee,
  Newsletter,
  ProductGrid,
  ProductSpotlight,
  PromoShowcase,
  Section,
  TestimonialSection,
  TextInput,
  type HeroTone,
  type SectionTone,
} from "@agency/components";
import {
  parseHomeLayout,
  type HomeLayoutSection,
  type StoreSettings,
} from "@agency/commerce-core";
import type { ReactNode } from "react";

import type { CollectionCardData } from "~/components/CollectionCard";
import { ProductCard, type ProductCardData } from "~/components/ProductCard";
import type { selectHomeHero } from "~/lib/home-hero";

import { HeroSection } from "./hero-section";
import { SectionActionLink, type SectionAction } from "./section-intro";

export interface HomeSectionsProps {
  settings: StoreSettings;
  products: readonly ProductCardData[];
  collections: readonly CollectionCardData[];
  fallbackHero: ReturnType<typeof selectHomeHero>;
}

function tone(value: HomeLayoutSection["tone"]): SectionTone {
  return value === "contrast" ? "brand" : (value ?? "transparent");
}

function heroTone(value: HomeLayoutSection["tone"]): HeroTone {
  return value === "contrast" ? "brand" : (value ?? "transparent");
}

function action(
  label: string | undefined,
  url: string | undefined,
  variant: SectionAction["variant"] = "primary",
): ReactNode {
  return label && url ? <SectionActionLink action={{ label, to: url, variant }} /> : undefined;
}

function settingsForLegacySection(
  section: HomeLayoutSection,
  settings: StoreSettings,
): HomeLayoutSection {
  if (section.variant !== undefined) return section;
  if (section.type === "hero") {
    return {
      ...section,
      variant: settings.hero_variant,
      title: settings.hero_title || undefined,
      description: settings.hero_description || undefined,
      image: settings.hero_image || undefined,
      imageAlt: settings.hero_image_alt || undefined,
      actionLabel: settings.hero_button,
      actionUrl: settings.hero_link,
    };
  }
  if (section.type === "products") {
    return { ...section, title: settings.products_heading, columns: 4 };
  }
  if (section.type === "collections") {
    return {
      ...section,
      title: settings.collections_heading,
      columns: Number(settings.collection_columns) as 2 | 3 | 4,
    };
  }
  return section;
}

function LandingSection({
  section: original,
  settings,
  products,
  collections,
  fallbackHero,
}: HomeSectionsProps & { section: HomeLayoutSection }): ReactNode {
  const section = settingsForLegacySection(original, settings);
  const id = section.id;
  const sectionTone = tone(section.tone);
  const commonAction = action(section.actionLabel, section.actionUrl);

  switch (section.type) {
    case "hero": {
      return (
        <HeroSection
          id={id}
          title={section.title || fallbackHero.heading}
          description={section.description || fallbackHero.description || undefined}
          image={
            section.image
              ? { url: section.image, altText: section.imageAlt ?? "" }
              : fallbackHero.image
          }
          actions={[
            {
              label: section.actionLabel || settings.hero_button,
              to: section.actionUrl || settings.hero_link,
              variant: "primary",
            },
          ]}
          variant={(section.variant ?? "split") as "split" | "centered" | "overlay" | "minimal" | "compact"}
          tone={heroTone(section.tone)}
          mediaPosition={section.mediaPosition}
        />
      );
    }
    case "products": {
      const limit = section.limit ?? 8;
      return (
        <Section id={id} tone={sectionTone} container="wide" data-home-section="products">
          <ProductGrid
            variant={(section.variant ?? "grid") as "grid" | "rail"}
            eyebrow={section.eyebrow}
            heading={section.title}
            description={section.description}
            action={commonAction}
            columns={section.columns ?? 4}
            items={products.slice(0, limit).map((product) => (
              <ProductCard key={product.handle} product={product} />
            ))}
          />
        </Section>
      );
    }
    case "collections": {
      return (
        <CollectionGrid
          id={id}
          data-home-section="collections"
          variant={(section.variant ?? "grid") as "grid" | "mosaic" | "rail" | "minimal"}
          heading={section.title}
          description={section.description}
          action={commonAction}
          collections={collections.slice(0, section.limit ?? collections.length).map((collection) => {
            const count = collection.productCountProbe.nodes.length;
            return {
              id: collection.handle,
              title: collection.title,
              href: `/collections/${collection.handle}`,
              countLabel: collection.productCountProbe.pageInfo.hasNextPage
                ? "100+ items"
                : `${count} ${count === 1 ? "item" : "items"}`,
              image: collection.image
                ? {
                    src: collection.image.url,
                    alt: collection.image.altText ?? collection.title,
                    width: collection.image.width ?? undefined,
                    height: collection.image.height ?? undefined,
                  }
                : undefined,
            };
          })}
        />
      );
    }
    case "features":
      return (
        <FeatureGrid
          id={id}
          variant={(section.variant ?? "minimal") as "minimal" | "cards" | "bordered" | "icon-left"}
          eyebrow={section.eyebrow}
          heading={section.title}
          description={section.description}
          action={commonAction}
          columns={section.columns ?? 4}
          features={section.items.map((item, index) => ({
            id: item.id ?? String(index),
            title: item.title!,
            description: item.description,
            href: item.actionUrl,
            actionLabel: item.actionLabel,
          }))}
        />
      );
    case "story":
      return (
        <EditorialStory
          id={id}
          variant={(section.variant ?? "alternating") as "alternating" | "stacked" | "editorial"}
          tone={sectionTone}
          heading={section.title}
          description={section.description}
          blocks={section.items.map((item, index) => ({
            id: item.id ?? String(index),
            title: item.title!,
            body: item.description,
            mediaPosition: index % 2 === 1 && section.mediaPosition === undefined
              ? "start"
              : section.mediaPosition,
            media: item.image
              ? { src: item.image, alt: item.imageAlt ?? "" }
              : undefined,
            action: action(item.actionLabel, item.actionUrl, "outline"),
          }))}
        />
      );
    case "campaign":
      return (
        <Section id={id} spacing="md" container="wide" data-home-section="campaign">
          <PromoShowcase
            variant={(section.variant ?? "split") as "split" | "overlay" | "banner"}
            tone={heroTone(section.tone)}
            eyebrow={section.eyebrow}
            title={section.title!}
            description={section.description}
            offer={section.offer}
            legalText={section.legalText}
            mediaPosition={section.mediaPosition}
            media={section.image ? { src: section.image, alt: section.imageAlt ?? "" } : undefined}
            primaryAction={commonAction}
          />
        </Section>
      );
    case "logos":
      return (
        <LogoCloud
          id={id}
          variant={(section.variant ?? "grid") as "grid" | "rail" | "inline"}
          heading={section.title}
          items={section.items.map((item, index) => ({
            id: item.id ?? String(index),
            name: item.title!,
            href: item.actionUrl,
            image: item.image
              ? { src: item.image, alt: item.imageAlt ?? item.title! }
              : undefined,
          }))}
        />
      );
    case "testimonials":
      return (
        <TestimonialSection
          id={id}
          variant={(section.variant ?? "grid") as "quote" | "card" | "grid"}
          heading={section.title}
          description={section.description}
          columns={section.columns === 4 ? 3 : (section.columns ?? 3)}
          items={section.items.map((item, index) => ({
            id: item.id ?? String(index),
            quote: item.quote!,
            name: item.author!,
            role: item.role,
          }))}
        />
      );
    case "faq":
      return (
        <Section id={id} tone={sectionTone} container="wide">
          <Faq
            variant={(section.variant ?? "stacked") as "stacked" | "split"}
            eyebrow={section.eyebrow}
            heading={section.title}
            description={section.description}
            items={section.items.map((item, index) => ({
              id: item.id ?? String(index),
              question: item.question!,
              answer: item.answer!,
            }))}
          />
        </Section>
      );
    case "newsletter":
      return (
        <Newsletter
          id={id}
          variant={(section.variant ?? "inline") as "inline" | "split" | "card"}
          tone={sectionTone}
          title={section.title!}
          description={section.description}
          media={section.image ? { src: section.image, alt: section.imageAlt ?? "" } : undefined}
          form={(
            <form action={section.formAction} method="post" className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end">
              <div className="min-w-0 flex-1">
                <Field label={section.eyebrow || "Email address"} required>
                  <TextInput type="email" name="email" autoComplete="email" required />
                </Field>
              </div>
              <Button type="submit" className="sm:shrink-0">
                {section.actionLabel || "Subscribe"}
              </Button>
            </form>
          )}
        />
      );
    case "marquee":
      return (
        <Marquee
          id={id}
          mode={(section.variant ?? "static") as "static" | "scroll" | "motion"}
          tone={sectionTone === "transparent" ? "muted" : sectionTone}
          label={section.title || "Store highlights"}
          items={section.items.map((item, index) => ({
            id: item.id ?? String(index),
            content: item.title!,
          }))}
        />
      );
    case "spotlight": {
      const product = products.find((entry) => entry.handle === section.productHandle) ?? products[0];
      const image = section.image ?? product?.featuredImage?.url;
      if (!product && !image) return null;
      return (
        <Section id={id} tone={sectionTone} container="wide">
          <ProductSpotlight
            variant={(section.variant ?? "split") as "split" | "stacked" | "editorial"}
            mediaPosition={section.mediaPosition}
            eyebrow={section.eyebrow}
            title={section.title || product?.title || "Featured product"}
            summary={section.description}
            media={image ? (
              <img
                src={image}
                alt={section.imageAlt || product?.featuredImage?.altText || product?.title || ""}
                className="h-full w-full object-cover"
                loading="lazy"
              />
            ) : <Container max="content">Product media unavailable</Container>}
            features={section.items.map((item, index) => ({
              id: item.id ?? String(index),
              title: item.title!,
              description: item.description,
            }))}
            actions={commonAction ?? (product ? action("View product", `/products/${product.handle}`) : undefined)}
          />
        </Section>
      );
    }
  }
}

export function HomeSections(props: HomeSectionsProps): ReactNode {
  const layout = parseHomeLayout(props.settings.sections);
  return layout.sections
    .filter((section) => section.enabled)
    .map((section) => (
      <LandingSection key={section.id} {...props} section={section} />
    ));
}
