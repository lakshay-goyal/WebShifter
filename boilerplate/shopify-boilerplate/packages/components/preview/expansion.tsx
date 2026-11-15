import {
  Button,
  CollectionGrid,
  EditorialStory,
  LogoCloud,
  Marquee,
  Newsletter,
  Price,
  ProductComparison,
  ProductDetail,
  ProductSpotlight,
  PromoShowcase,
  PurchaseOptions,
  ReviewsSection,
} from "../src";

export const expansionImage = {
  src: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='960' height='720'%3E%3Crect fill='%23d9ddd7' width='960' height='720'/%3E%3Ccircle fill='%238b9c87' cx='480' cy='360' r='180'/%3E%3C/svg%3E",
  alt: "Abstract fixture product",
  width: 960,
  height: 720,
};

function FixtureAction({ children = "View fixture" }: { children?: string }) {
  return <Button size="sm" variant="outline">{children}</Button>;
}

export function ExpansionPreview() {
  const media = <img src={expansionImage.src} alt={expansionImage.alt} width={960} height={720} />;

  return (
    <div className="expansion-preview">
      <section data-composition="editorial" data-ui-theme="editorial" aria-labelledby="editorial-title">
        <h2 id="editorial-title">Editorial composition fixture</h2>
        <p>Restrained type, square geometry, linear story rhythm and catalog comparison. All content is fictional fixture data.</p>
        <PromoShowcase
          variant="split"
          eyebrow="Editorial campaign"
          title="Considered objects for everyday rituals"
          description="A long-form campaign area with independently tuned composition and media."
          primaryAction={<FixtureAction />}
          media={expansionImage}
        />
        <CollectionGrid
          variant="minimal"
          heading="Curated collections"
          collections={["Objects", "Materials", "Journal"].map((title) => ({
            title,
            href: `#collection-${title.toLowerCase()}`,
            image: expansionImage,
          }))}
        />
        <EditorialStory
          variant="alternating"
          heading="Material stories"
          blocks={[
            { id: "origin", title: "Origin and process", body: "A fixture story with copy before imagery in the document reading order.", media: expansionImage, action: <FixtureAction /> },
            { id: "care", title: "Designed for care", body: "Alternate media positioning changes the wide-screen rhythm without hiding content on narrow screens.", media: expansionImage },
          ]}
        />
        <ProductSpotlight
          title="Fixture product spotlight"
          eyebrow="Product story"
          summary="A reusable split feature with caller-owned media, actions and specifications."
          media={media}
          features={[{ title: "Caller feature", description: "Factual fixture copy only." }]}
          specs={[{ label: "Fixture material", value: "Supplied value" }]}
          actions={<FixtureAction />}
        />
        <ProductComparison
          heading="Compare fixture products"
          products={[
            { id: "a", name: "Fixture A", price: <Price amount={40} formatted="$40" />, action: <FixtureAction /> },
            { id: "b", name: "Fixture B", price: <Price amount={65} formatted="$65" />, action: <FixtureAction /> },
          ]}
          features={[
            { id: "material", label: "Material", values: { a: " supplied", b: " supplied" } },
            { id: "availability", label: "Available", values: { a: true, b: false } },
            { id: "unknown", label: "Unknown data", values: { a: { state: "unknown" as const }, b: { state: "not-applicable" as const } } },
          ]}
        />
      </section>

      <section data-composition="playful" aria-labelledby="playful-title">
        <h2 id="playful-title">Expressive composition fixture</h2>
        <p>Rounded media, flowing ribbons, mosaic merchandising and rich purchase/review states. No real offer, subscription or review is asserted.</p>
        <Marquee
          mode="motion"
          defaultPaused
          label="Fixture highlights with controllable motion"
          items={[{ id: "one", content: "Original fixture benefit" }, { id: "two", content: "Second fixture benefit" }, { id: "three", content: "Third fixture benefit" }]}
        />
        <PromoShowcase
          variant="overlay"
          eyebrow="Expressive campaign"
          title="Make room for a little delight"
          offer="Caller-authored offer copy"
          legalText="Fixture terms only; no promotion is active."
          primaryAction={<Button size="sm">Fixture action</Button>}
          media={expansionImage}
        />
        <CollectionGrid
          variant="mosaic"
          heading="Shop the fixture edit"
          collections={["Flavour", "Format", "Occasion", "Gift"].map((title) => ({
            title,
            href: `#fixture-${title.toLowerCase()}`,
            image: expansionImage,
            description: "Fixture collection copy",
          }))}
        />
        <LogoCloud
          variant="rail"
          heading="Fixture stockists"
          items={["North", "South", "East", "West"].map((name) => ({ name, href: `#${name.toLowerCase()}` }))}
        />
        <ProductDetail
          variant="split"
          media={media}
          info={<div><p>Fixture product type</p><h3>Expressive fixture product</h3><p>Caller-authored product information.</p></div>}
          purchase={(
            <PurchaseOptions
              label="Fixture purchase choices"
              description="Selections are local to this gallery and never create a cart or billing plan."
              options={[
                { id: "once", kind: "one-time", label: "One-time fixture", price: "$30" },
                { id: "plan", kind: "subscription", label: "Subscription-shaped fixture", price: "$27", priceSuffix: "per fixture interval" },
                { id: "group", kind: "bundle", label: "Unavailable fixture group", disabled: true },
              ]}
            />
          )}
          details={<p>Fixture product specifications, care copy and provider-independent content.</p>}
        />
        <ReviewsSection
          variant="editorial"
          heading="Fixture review states"
          summary={{ average: 4.5, count: 2 }}
          distribution={[{ rating: 5, count: 1 }, { rating: 4, count: 1 }]}
          reviews={[
            { id: "fixture-review-a", author: "Fixture reviewer A", title: "Fixture feedback title", body: "This is explicitly fictional fixture review copy.", rating: { value: 5 }, source: "Fixture source" },
            { id: "fixture-review-b", author: "Fixture reviewer B", body: "A second fictional review demonstrates metadata and layouts.", rating: { value: 4 }, verified: true, verifiedLabel: "Fixture verified" },
          ]}
        />
        <Newsletter
          variant="split"
          title="Provider-owned form fixture"
          description="The shared shell never submits or claims a subscription."
          media={expansionImage}
          privacy="Gallery only: no address is stored or sent."
          form={(
            <form aria-label="Fixture newsletter" onSubmit={(event) => event.preventDefault()} className="flex min-w-0 gap-2">
              <label className="min-w-0 flex-1">Fixture email<input className="mt-1 w-full rounded border p-3" type="email" name="fixture-email" /></label>
              <Button type="submit">Preview</Button>
            </form>
          )}
        />
      </section>
    </div>
  );
}
