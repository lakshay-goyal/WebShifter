// @ts-expect-error The repository executes this fixture with Bun; storefront app types stay runtime-agnostic.
import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { parseStoreSettings } from "@agency/commerce-core";

import type { CollectionCardData } from "~/components/CollectionCard";
import type { ProductCardData } from "~/components/ProductCard";

import { HomeSections } from "./home-sections";

const products = [
  {
    handle: "fixture-product",
    title: "Fixture product",
    featuredImage: { url: "https://cdn.shopify.com/fixture.jpg", altText: "Fixture", width: 640, height: 480 },
    images: { nodes: [] },
    availableForSale: true,
    priceRange: { minVariantPrice: { amount: "20.00", currencyCode: "USD" } },
    compareAtPriceRange: { minVariantPrice: { amount: "25.00", currencyCode: "USD" } },
  },
] as unknown as ProductCardData[];

const collections = [
  {
    handle: "fixtures",
    title: "Fixture collection",
    image: { url: "https://cdn.shopify.com/collection.jpg", altText: "Collection", width: 640, height: 480 },
    products: { nodes: [] },
    productCountProbe: { nodes: [], pageInfo: { hasNextPage: false } },
  },
] as unknown as CollectionCardData[];

const fallbackHero = {
  heading: "Fallback shop",
  description: null,
  image: null,
  to: "/collections",
};

function render(sections: string) {
  return renderToStaticMarkup(
    <MemoryRouter>
      <HomeSections
        settings={parseStoreSettings({ sections })}
        products={products}
        collections={collections}
        fallbackHero={fallbackHero}
      />
    </MemoryRouter>,
  );
}

describe("published home section composition", () => {
  test("legacy CSV retains merchant content and all three section families", () => {
    const html = render("hero,products,collections");
    expect(html).toContain("Fallback shop");
    expect(html).toContain("New arrivals");
    expect(html).toContain("Shop by category");
    expect(html).toContain("Fixture product");
    expect(html).toContain("Fixture collection");
  });

  test("structured layouts repeat families and select their independent variants", () => {
    const html = render(JSON.stringify({
      version: 1,
      sections: [
        { id: "new-products", type: "products", enabled: true, variant: "rail", title: "Latest fixtures", items: [] },
        { id: "best-products", type: "products", enabled: true, variant: "grid", title: "Fixture bestsellers", items: [] },
        { id: "hidden-story", type: "story", enabled: false, items: [{ title: "Hidden story" }] },
      ],
    }));
    expect((html.match(/data-slot="product-grid-section"/g) ?? []).length).toBe(2);
    expect(html).toContain('data-variant="rail"');
    expect(html).toContain("Latest fixtures");
    expect(html).toContain("Fixture bestsellers");
    expect(html).not.toContain("Hidden story");
  });

  test("renders editorial, campaign, logo, FAQ and motion sections from validated content", () => {
    const html = render(JSON.stringify({
      version: 1,
      sections: [
        { id: "campaign", type: "campaign", enabled: true, variant: "overlay", title: "Client campaign", offer: "Verified offer", actionLabel: "Shop", actionUrl: "/collections", items: [] },
        { id: "story", type: "story", enabled: true, variant: "alternating", items: [{ id: "origin", title: "Our process", description: "Client-authored process" }] },
        { id: "logos", type: "logos", enabled: true, items: [{ title: "Stockist", actionUrl: "/pages/stockist" }] },
        { id: "questions", type: "faq", enabled: true, items: [{ question: "Fixture question?", answer: "Fixture answer." }] },
        { id: "benefits", type: "marquee", enabled: true, variant: "motion", items: [{ title: "Verified benefit" }, { title: "Second benefit" }] },
      ],
    }));
    expect(html).toContain("Client campaign");
    expect(html).toContain("Our process");
    expect(html).toContain("Stockist");
    expect(html).toContain("Fixture question?");
    expect(html).toContain('data-slot="marquee-toggle"');
    expect(html).toContain("Pause animation");
  });

  test("newsletter forms only render with an explicit secure provider endpoint", () => {
    const html = render(JSON.stringify({
      version: 1,
      sections: [
        { id: "updates", type: "newsletter", enabled: true, title: "Updates", formAction: "https://provider.example/subscribe", actionLabel: "Join", items: [] },
      ],
    }));
    expect(html).toContain('action="https://provider.example/subscribe"');
    expect(html).toContain('type="email"');
    expect(html).not.toContain("Thanks");
  });
});
