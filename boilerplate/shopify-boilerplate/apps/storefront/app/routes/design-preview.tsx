import { Button, Price } from "@agency/components";
import { Link } from "react-router";

import {
  CartSummarySection,
  CollectionGridSection,
  HeroSection,
  ProductDetailsSection,
  ProductGallerySection,
  ProductGridSection,
} from "~/components/sections";
import {
  DESIGN_DIRECTIONS,
  directionStyle,
  resolveDirection,
} from "~/design-preview/directions";
import {
  DESIGN_PREVIEW_HEADERS,
  DESIGN_PREVIEW_PAGES,
  isDesignPreviewEnabled,
  parseDesignPreviewPage,
} from "~/design-preview/guard";
import {
  SAMPLE_CART,
  SAMPLE_COLLECTIONS,
  SAMPLE_GALLERY,
  SAMPLE_HERO_IMAGE,
  SAMPLE_PRODUCTS,
} from "~/design-preview/sample-data";
import {
  SignatureHeroScene,
  SignatureMotif,
  SignatureSystemSummary,
} from "~/design-preview/signature-slots";
import { envContext } from "~/lib/env";

import type { Route } from "./+types/design-preview";

/**
 * Design approval surface: real theme tokens and components with SAMPLE data.
 * Dev server only; every production build (including `vite preview`) 404s
 * unless DESIGN_PREVIEW=1 is set in the environment; always noindex.
 * Concept directions switch with ?direction=<id>; ?page=home|pdp narrows the view.
 * `cli.py stamp-design` hashes this route and app/design-preview/ for approval.
 */
export function loader({ context, request }: Route.LoaderArgs) {
  if (!isDesignPreviewEnabled(context.get(envContext), process.env.NODE_ENV)) {
    throw new Response("Not found", { status: 404, headers: DESIGN_PREVIEW_HEADERS });
  }
  const url = new URL(request.url);
  const direction = resolveDirection(url.searchParams.get("direction"));
  return {
    directionId: direction.id,
    page: parseDesignPreviewPage(url.searchParams.get("page")),
  };
}

export function headers() {
  return DESIGN_PREVIEW_HEADERS;
}

export function meta(_: Route.MetaArgs) {
  return [
    { title: "Design preview (sample data)" },
    { name: "robots", content: "noindex, nofollow" },
  ];
}

const switchClass =
  "border-border bg-surface text-on-surface hover:bg-surface-secondary inline-flex min-h-11 items-center rounded-button border px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current";

export default function DesignPreviewRoute({ loaderData }: Route.ComponentProps) {
  const direction = resolveDirection(loaderData.directionId);
  const page = loaderData.page;
  const product = SAMPLE_PRODUCTS[0]!;
  const href = (next: { direction?: string; page?: string }) =>
    `/design-preview?direction=${next.direction ?? direction.id}&page=${next.page ?? page}`;

  return (
    <main
      className="flex-1"
      id="main-content"
      tabIndex={-1}
      data-design-preview=""
      data-design-direction={direction.id}
      style={directionStyle(direction)}
    >
      <aside
        aria-label="Design preview controls"
        className="bg-surface-secondary border-border text-on-surface border-b px-4 py-3"
      >
        <p className="text-sm font-semibold">
          Design preview — SAMPLE data, not client content. Direction: {direction.name}
        </p>
        <nav aria-label="Concept directions" className="mt-2 flex flex-wrap gap-2">
          {DESIGN_DIRECTIONS.map((item) => (
            <Link
              key={item.id}
              to={href({ direction: item.id })}
              className={switchClass}
              aria-current={item.id === direction.id ? "page" : undefined}
            >
              {item.name}
            </Link>
          ))}
          {DESIGN_PREVIEW_PAGES.map((item) => (
            <Link
              key={item}
              to={href({ page: item })}
              className={switchClass}
              aria-current={item === page ? "page" : undefined}
            >
              {item === "all" ? "All surfaces" : item === "home" ? "Home" : "Product page"}
            </Link>
          ))}
        </nav>
      </aside>

      <SignatureSystemSummary direction={direction} />

      {page !== "pdp" ? (
        <>
          <SignatureHeroScene direction={direction}>
            <HeroSection
              eyebrow="Sample hero"
              title="Sample hero headline for the selected direction"
              description="Hero scene, type scale and imagery treatment come from the client signature layer."
              image={SAMPLE_HERO_IMAGE}
              actions={[{ label: "Sample primary action", to: href({ page: "pdp" }), variant: "primary" }]}
              variant="split"
            />
          </SignatureHeroScene>
          <SignatureMotif direction={direction} />
          <CollectionGridSection
            id="preview-collections"
            eyebrow="Sample collection grid"
            heading="Sample collections"
            collections={SAMPLE_COLLECTIONS}
          />
          <ProductGridSection
            id="preview-products"
            eyebrow="Sample product cards"
            heading="Sample products"
            products={SAMPLE_PRODUCTS}
          />
        </>
      ) : null}

      {page !== "home" ? (
        <ProductDetailsSection
          id="preview-pdp"
          media={<ProductGallerySection images={SAMPLE_GALLERY} variant="thumbnails-bottom" ratio="product" />}
          info={
            <div className="flex flex-col gap-4 pt-4">
              <p className="type-body-sm text-on-surface-secondary uppercase">Sample vendor</p>
              <h1 className="type-display text-on-surface">{product.title}</h1>
              <Price
                variant="inline"
                amount={Number.parseFloat(product.priceRange.minVariantPrice.amount)}
                formatted={`$${product.priceRange.minVariantPrice.amount}`}
              />
              <p className="text-on-surface-secondary text-sm">
                Above-the-fold PDP composition. Purchase controls are disabled in the preview.
              </p>
              <Button disabled>Add to cart (sample, disabled)</Button>
            </div>
          }
        />
      ) : null}

      {page === "all" ? (
        <div className="mx-auto w-full max-w-md px-4 py-12">
          <CartSummarySection
            cart={SAMPLE_CART}
            heading="Sample cart summary"
            checkoutHref={null}
            note="Sample cart. Checkout is disabled in the design preview."
          />
        </div>
      ) : null}
    </main>
  );
}
