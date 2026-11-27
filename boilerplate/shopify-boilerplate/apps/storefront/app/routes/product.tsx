import {
  parseProductLayout,
  parseReviewSummary,
  productFullWidthModules,
  productInfoModules,
  withVariantOptions,
  readGraphqlData,
  type ProductModule,
} from "@agency/commerce-core";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Alert,
  Badge,
  Button,
  Grid,
  Image,
  Price,
  QuantitySelector as SharedQuantitySelector,
  Rating,
  Section,
  Stack,
} from "@agency/components";
import {
  AnalyticsEvent,
  buildProductSelectionSearchParams,
  canAddToCart,
  getSelectedProductOptions,
  gql,
  type SelectedOption,
} from "@shopify/hydrogen";
import { ShopPayButton } from "@shopify/hydrogen/react";
import { useEffect, useMemo, useState, type MouseEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";

import { ProductCard, PRODUCT_CARD_FRAGMENT } from "~/components/ProductCard";
import { RecentlyViewedTracker } from "~/components/sections/recently-viewed-section";
import { ButtonLink, PageContainer } from "~/components/ui";
import { openCartDrawer } from "~/lib/cart-drawer";
import { formatPrice, salePercent } from "~/lib/money";
import { ProductProvider, useProductForm } from "~/lib/product";
import { settingsContext } from "~/lib/settings";
import { storefrontClientContext } from "~/lib/storefront";
import { formatPageTitle, getShopNameFromRootMatch } from "~/lib/storefront-shop";

import type { Route } from "./+types/product";

const PRODUCT_VARIANT_FRAGMENT = gql(`
  fragment ProductVariantFields on ProductVariant {
    id
    title
    availableForSale
    quantityAvailable
    selectedOptions {
      name
      value
    }
    price {
      amount
      currencyCode
    }
    compareAtPrice {
      amount
      currencyCode
    }
    image {
      id
      url
      altText
      width
      height
    }
    product {
      title
      handle
    }
    sku
  }
`);

const PRODUCT_QUERY = gql(
  `
    query ProductPage($handle: String!, $selectedOptions: [SelectedOptionInput!]!, $country: CountryCode, $language: LanguageCode) @inContext(country:$country, language:$language) {
      product(handle: $handle) {
        id
        handle
        title
        vendor
        description
        descriptionHtml
        requiresSellingPlan
        encodedVariantExistence
        encodedVariantAvailability
        # Real-data-only layout modules. Each renders nothing when absent.
        dimensions: metafield(namespace: "custom", key: "dimensions") {
          value
        }
        specifications: metafield(namespace: "custom", key: "specifications") {
          value
        }
        reviewRating: metafield(namespace: "reviews", key: "rating") {
          value
        }
        reviewCount: metafield(namespace: "reviews", key: "rating_count") {
          value
        }
        featuredImage {
          id
          url
          altText
          width
          height
        }
        images(first: 8) {
          nodes {
            id
            url
            altText
            width
            height
          }
        }
        priceRange {
          minVariantPrice {
            amount
            currencyCode
          }
          maxVariantPrice {
            amount
            currencyCode
          }
        }
        options {
          name
          optionValues {
            name
            firstSelectableVariant {
              ...ProductVariantFields
            }
            swatch {
              color
              image {
                previewImage {
                  url
                }
              }
            }
          }
        }
        selectedOrFirstAvailableVariant(
          selectedOptions: $selectedOptions
          ignoreUnknownOptions: true
          caseInsensitiveMatch: true
        ) {
          ...ProductVariantFields
        }
        adjacentVariants(
          selectedOptions: $selectedOptions
          ignoreUnknownOptions: true
          caseInsensitiveMatch: true
        ) {
          ...ProductVariantFields
        }
      }
      products(first: 9) {
        nodes {
          ...ProductCard
        }
      }
    }
  `,
  [PRODUCT_VARIANT_FRAGMENT, PRODUCT_CARD_FRAGMENT],
);

export function meta({ matches }: Route.MetaArgs) {
  const shopName = getShopNameFromRootMatch(matches[0]);
  return [
    { title: formatPageTitle("Product", shopName) },
    {
      name: "description",
      content: `Shop the ${shopName} product detail page.`,
    },
  ];
}

export async function loader({ context, params, request }: Route.LoaderArgs) {
  const handle = params.handle;
  if (!handle) throw new Response("Not Found", { status: 404 });

  const storefrontClient = context.get(storefrontClientContext);
  const selectedOptions = getSelectedProductOptions({
    searchParams: new URL(request.url).searchParams,
  });
  const data = readGraphqlData(await storefrontClient.graphql(PRODUCT_QUERY, {
    variables: { handle, selectedOptions },
  }));

  if (!data?.product) throw new Response("Not Found", { status: 404 });

  const layout = parseProductLayout(context.get(settingsContext).product_layout);
  const related = layout.modules.find((module) => module.type === "related");

  return {
    product: data.product,
    layout,
    relatedProducts: data.products.nodes
      .filter((product) => product.handle !== data.product?.handle)
      .slice(0, related?.type === "related" ? related.limit : 4),
  };
}

type ProductData = Route.ComponentProps["loaderData"]["product"];
type ProductVariant = NonNullable<ProductData["selectedOrFirstAvailableVariant"]>;
type RelatedProduct = Route.ComponentProps["loaderData"]["relatedProducts"][number];

type ProductImage = {
  id?: string | null;
  url: string;
  altText?: string | null;
  width?: number | null;
  height?: number | null;
};

type SwatchValue = {
  color?: string | null;
  imageUrl?: string | null;
};

function toRouterLocation(url: string) {
  return url;
}

function variantUrl(
  product: { handle: string; options: Array<{ name: string }> },
  selectedOptions: SelectedOption[],
  handle = product.handle,
  base: URLSearchParams = new URLSearchParams(),
) {
  const params = buildProductSelectionSearchParams({
    selectedOptions,
    optionNames: product.options.map((option) => option.name),
    base,
  });
  const query = params.toString();
  return `/products/${handle}${query ? `?${query}` : ""}`;
}

function buildSwatchLookup(product: ProductData) {
  const lookup = new Map<string, SwatchValue>();
  for (const option of product.options) {
    for (const value of option.optionValues) {
      const swatch = value.swatch;
      lookup.set(`${option.name}:${value.name}`, {
        color: swatch?.color ?? null,
        imageUrl: swatch?.image?.previewImage?.url ?? null,
      });
    }
  }
  return lookup;
}

function hasSwatchData(product: ProductData, optionName: string) {
  const option = product.options.find((candidate) => candidate.name === optionName);
  return Boolean(
    option?.optionValues.some(
      (value) => value.swatch?.color || value.swatch?.image?.previewImage?.url,
    ),
  );
}

function ProductViewedTracker({ product }: { product: ProductData }) {
  useEffect(() => {
    const selectedVariant = product.selectedOrFirstAvailableVariant;
    window.Shopify?.analytics?.publish(AnalyticsEvent.PRODUCT_VIEWED, {
      products: [
        {
          id: product.id,
          title: product.title,
          price: selectedVariant?.price ?? product.priceRange.minVariantPrice,
          vendor: product.vendor ?? "",
          variantId: selectedVariant?.id ?? product.id,
          variantTitle: selectedVariant?.title ?? product.title,
          quantity: 1,
          sku: selectedVariant?.sku,
        },
      ],
    });
  }, [product]);

  return null;
}

function useGalleryImages(product: ProductData, selectedVariant: ProductVariant | null) {
  return useMemo(() => {
    const images: ProductImage[] = [];
    const seen = new Set<string>();
    const addImage = (image: ProductImage | null | undefined) => {
      if (!image?.url || seen.has(image.url)) return;
      seen.add(image.url);
      images.push(image);
    };

    addImage(selectedVariant?.image ?? product.featuredImage ?? product.images.nodes[0]);
    for (const image of product.images.nodes) addImage(image);
    return images;
  }, [product, selectedVariant]);
}

function galleryDotClass(active: boolean) {
  if (active) return "bg-on-surface size-2 rounded-full";
  return "bg-on-surface/30 size-2 rounded-full";
}

type GalleryStyle = Extract<ProductModule, { type: "gallery" }>["style"];

const GALLERY_TRACK: Record<GalleryStyle, string> = {
  grid: "md:grid md:grid-cols-2 md:overflow-visible",
  stack: "md:grid md:grid-cols-1 md:gap-2 md:overflow-visible",
  single: "md:grid md:grid-cols-1 md:overflow-visible",
};

function ProductGallery({
  product,
  selectedVariant,
  style = "grid",
}: {
  product: ProductData;
  selectedVariant: ProductVariant | null;
  style?: GalleryStyle;
}) {
  const allImages = useGalleryImages(product, selectedVariant);
  const images = style === "single" ? allImages.slice(0, 1) : allImages;
  const primaryImageUrl = images[0]?.url;
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => setActiveIndex(0), [primaryImageUrl]);

  return (
    <div data-testid="product-gallery" data-gallery-style={style}>
      <div
        role="region"
        aria-roledescription="carousel"
        aria-label={product.title}
        className="relative grid"
      >
        <div
          data-product-gallery-track
          className={`flex snap-x snap-mandatory overflow-x-auto ${GALLERY_TRACK[style]}`}
          style={{ scrollbarWidth: "none" }}
          tabIndex={0}
          onScroll={(event) => {
            const track = event.currentTarget;
            if (track.clientWidth > 0) {
              setActiveIndex(Math.round(track.scrollLeft / track.clientWidth));
            }
          }}
        >
          {images.map((image, index) => (
            <div
              key={image.url}
              role="group"
              aria-roledescription="slide"
              aria-label={`Slide ${index + 1} of ${images.length}`}
              className="w-full shrink-0 snap-center contain-paint md:w-auto md:shrink"
            >
              <Image
                src={image.url}
                alt={image.altText ?? product.title}
                width={image.width ?? undefined}
                height={image.height ?? undefined}
                ratio="square"
                radius="none"
                fit="cover"
                sizes={style === "grid" ? "(min-width: 768px) 30vw, 100vw" : "(min-width: 768px) 60vw, 100vw"}
                loading={index === 0 ? "eager" : "lazy"}
                fetchPriority={index === 0 ? "high" : "auto"}
                data-testid={index === 0 ? "product-gallery-image" : undefined}
              />
            </div>
          ))}
        </div>
        {images.length > 1 ? (
          <div className="absolute inset-x-0 bottom-4 z-10 flex items-center justify-center gap-3 md:hidden">
            <div
              data-slideshow-dots
              role="group"
              aria-label="Slideshow pagination"
              className="flex items-center justify-center gap-2"
            >
              {images.map((image, index) => (
                <span key={image.url} className={galleryDotClass(index === activeIndex)} />
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function PriceBlock({
  product,
  selectedVariant,
}: {
  product: ProductData;
  selectedVariant: ProductVariant | null;
}) {
  const price = selectedVariant?.price ?? product.priceRange.minVariantPrice;
  const compareAt = selectedVariant?.compareAtPrice;
  const percent = salePercent(price, compareAt);

  return (
    <div className="mt-4" data-product-price>
      <Price
        amount={Number.parseFloat(price.amount)}
        formatted={formatPrice(price)}
        compareAt={compareAt && percent ? Number.parseFloat(compareAt.amount) : undefined}
        compareAtFormatted={compareAt && percent ? formatPrice(compareAt) : undefined}
        discountLabel={percent ? `-${percent}%` : undefined}
        variant="standard"
        state={selectedVariant && !selectedVariant.availableForSale ? "unavailable" : "default"}
      />
    </div>
  );
}

function InventoryHint({ selectedVariant }: { selectedVariant: ProductVariant | null }) {
  if (!selectedVariant) return null;
  if (!selectedVariant.availableForSale) {
    return (
      <div className="mt-3" data-product-inventory>
        <Badge variant="soft" tone="danger" size="sm" dot>
          Out of stock
        </Badge>
      </div>
    );
  }

  const quantity = selectedVariant.quantityAvailable;
  if (quantity == null || quantity > 5) return null;

  return (
    <div className="mt-3" data-product-inventory>
      <Badge variant="soft" tone="warning" size="sm" dot>
        Only {quantity} left in stock
      </Badge>
    </div>
  );
}

// Mirrors React Router's own Link guard: a modified or non-primary click belongs to
// the browser (new tab, new window), so the href must stay in charge of it.
function isPlainActivation(event: MouseEvent<HTMLAnchorElement>) {
  return (
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.metaKey &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    (!event.currentTarget.target || event.currentTarget.target === "_self")
  );
}

function VariantOptions({
  product,
  swatches: swatchMode = "auto",
}: {
  product: ProductData;
  /** `auto` draws swatches when option values carry them; `pill` always uses text pills. */
  swatches?: "auto" | "pill";
}) {
  const { options, register } = useProductForm();
  const swatches = useMemo(() => buildSwatchLookup(product), [product]);
  const location = useLocation();
  const baseParams = useMemo(() => new URLSearchParams(location.search), [location.search]);

  return (
    <div className="swatch-buttons space-y-4">
      {options.map((option) => {
        const selectedValue = option.values.find((value) => value.selected)?.name;
        const renderSwatches = swatchMode === "auto" && hasSwatchData(product, option.name);
        const isColorOption = option.name.toLowerCase().includes("color");

        return (
          <fieldset key={option.name} className="space-y-2">
            <legend className="text-on-surface text-sm font-medium">
              {option.name}
              {selectedValue ? `: ${selectedValue}` : ""}
            </legend>
            <div className="flex flex-wrap gap-2" role="group" aria-label={option.name}>
              {option.values.map((variantOption) => {
                const valueName = variantOption.name;
                const registered = register("optionValue", {
                  optionName: option.name,
                  value: valueName,
                });
                const isCrossProduct = variantOption.handle !== product.handle;
                const linkTarget = variantUrl(
                  product,
                  variantOption.selectedOptions,
                  variantOption.handle,
                  baseParams,
                );
                const soldOut = !variantOption.available;
                const testId = isColorOption ? "color-swatch" : undefined;
                const swatch = renderSwatches ? swatches.get(`${option.name}:${valueName}`) : null;
                const swatchStyle = swatch?.imageUrl
                  ? { backgroundImage: `url("${swatch.imageUrl}")` }
                  : { backgroundColor: swatch?.color ?? undefined };

                const className = renderSwatches
                  ? `min-h-touch-target min-w-touch-target relative inline-flex cursor-pointer items-center justify-center motion-safe:transition-transform motion-safe:active:scale-[0.93] ${soldOut ? "opacity-50" : ""}`
                  : `option-pill focus-visible:outline-accent motion-safe:transition-[color,background-color,border-color,transform] motion-safe:active:scale-[0.97] ${variantOption.selected ? "is-selected" : ""} ${soldOut ? "opacity-50" : ""}`;
                const content = renderSwatches ? (
                  <>
                    <span
                      className={`swatch-md border-border relative inline-flex items-center justify-center overflow-hidden rounded-full border-2 ring-offset-2 ${variantOption.selected ? "border-interactive" : ""}`}
                      style={swatchStyle}
                    >
                      {variantOption.selected ? (
                        <span className="swatch-scrim absolute inset-0" />
                      ) : null}
                      {soldOut ? (
                        <svg
                          className="absolute inset-0 h-full w-full"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          aria-hidden="true"
                        >
                          <line x1="4" y1="4" x2="20" y2="20" />
                        </svg>
                      ) : null}
                    </span>
                    <span className="sr-only">
                      {valueName}
                      {soldOut ? " (Sold out)" : ""}
                    </span>
                  </>
                ) : (
                  `${valueName}${soldOut ? " (Sold out)" : ""}`
                );

                if (!isCrossProduct && !variantOption.exists) {
                  return (
                    <button
                      key={valueName}
                      type="button"
                      disabled
                      className={className}
                      aria-label={renderSwatches ? valueName : undefined}
                      aria-pressed={variantOption.selected}
                      data-testid={testId}
                    >
                      {content}
                    </button>
                  );
                }

                // Every selectable value is an <a> whichever product it belongs to. The
                // activated value flips from cross-product to same-product after the
                // navigation, and a change of element type there would remount the
                // focused control and drop focus to <body>.
                return (
                  <Link
                    key={valueName}
                    to={toRouterLocation(linkTarget)}
                    replace={!isCrossProduct}
                    preventScrollReset
                    className={className}
                    aria-label={renderSwatches ? valueName : undefined}
                    aria-current={variantOption.selected ? "true" : undefined}
                    data-testid={testId}
                    onClick={
                      isCrossProduct
                        ? undefined
                        : (event) => {
                            if (!isPlainActivation(event)) return;
                            registered.onClick();
                            // onSelect has already navigated with the provider's replace
                            // and revalidation settings. Letting Link navigate too would
                            // refetch the loader that a resolved selection just skipped.
                            event.preventDefault();
                          }
                    }
                  >
                    {content}
                  </Link>
                );
              })}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}

function QuantitySelector({
  quantity,
  setQuantity,
}: {
  quantity: number;
  setQuantity: (quantity: number) => void;
}) {
  return (
    <SharedQuantitySelector
      name="quantity"
      label="Quantity"
      value={quantity}
      min={1}
      max={99}
      size="md"
      onValueChange={setQuantity}
      data-testid="quantity-stepper"
    />
  );
}

function AddToCart({
  product,
  quantity,
  setQuantity,
  selectedVariant,
}: {
  product: ProductData;
  quantity: number;
  setQuantity: (quantity: number) => void;
  selectedVariant: ProductVariant | null;
}) {
  const { options, register, formProps, errors, pending } = useProductForm();
  const addable = canAddToCart(product, options);
  const buttonText = addable ? "Add to cart" : selectedVariant ? "Sold out" : "Select options";

  return (
    <>
      <form {...formProps({ afterSubmit: openCartDrawer })}>
        <div className="mt-6 mb-10 flex items-center gap-4">
          <QuantitySelector quantity={quantity} setQuantity={setQuantity} />
        </div>
        <input type="hidden" {...register("merchandiseId", {})} />
        <Button
          size="md"
          block
          {...register("addToCart", {})}
          disabled={!addable || pending}
          data-testid="add-to-cart"
        >
          {buttonText}
        </Button>
      </form>
      {selectedVariant ? (
        <div className="mt-3">
          <ShopPayButton
            variants={[{ id: selectedVariant.id, quantity }]}
            disabled={!addable || pending}
            width="100%"
            borderRadius="8px"
          />
        </div>
      ) : null}
      {[...errors.userErrors, ...errors.warnings, ...errors.networkErrors].length ? (
        <Stack gap="sm" className="mt-3">
          {errors.userErrors.map((error) => (
            <Alert
              key={error.message}
              variant="soft"
              tone="danger"
              description={error.message}
            />
          ))}
          {errors.warnings.map((warning) => (
            <Alert
              key={warning.message}
              variant="soft"
              tone="warning"
              description={warning.message}
            />
          ))}
          {errors.networkErrors.map((error) => (
            <Alert
              key={error.message}
              variant="soft"
              tone="danger"
              description={error.message}
            />
          ))}
        </Stack>
      ) : null}
    </>
  );
}

type MetafieldValue = { value: string } | null | undefined;

function metafieldLines(field: MetafieldValue): string[] {
  const value = field?.value?.trim();
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed.map(String).filter(Boolean);
  } catch {
    // Plain or multi-line text metafield.
  }
  return value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

function ProductSummary({
  product,
  selectedVariant,
}: {
  product: ProductData;
  selectedVariant: ProductVariant | null;
}) {
  return (
    <div className="pt-4 md:pt-8">
      {product.vendor ? (
        <p className="type-body-sm text-on-surface-secondary mb-4 tracking-wide uppercase">
          {product.vendor}
        </p>
      ) : null}
      <h1 className="type-display text-on-surface">{product.title}</h1>
      <PriceBlock product={product} selectedVariant={selectedVariant} />
      <InventoryHint selectedVariant={selectedVariant} />
    </div>
  );
}

function ProductDetailsAccordion({ product, title }: { product: ProductData; title?: string }) {
  return (
    <>
      <h2 className="sr-only">Product details</h2>
      <Accordion variant="divided" defaultOpen="description">
        <AccordionItem value="description">
          <AccordionTrigger>{title ?? "Description"}</AccordionTrigger>
          <AccordionContent>
            <div className="richtext text-on-surface-secondary text-sm">
              {product.descriptionHtml ? (
                <div dangerouslySetInnerHTML={{ __html: product.descriptionHtml }} />
              ) : (
                <p>{product.description}</p>
              )}
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </>
  );
}

function FactList({ title, lines, id }: { title: string; lines: string[]; id: string }) {
  if (!lines.length) return null;
  return (
    <section aria-labelledby={id} data-product-module={id}>
      <h2 id={id} className="type-heading-sm text-on-surface mb-2">
        {title}
      </h2>
      <ul className="text-on-surface-secondary m-0 list-none space-y-1 p-0 text-sm">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </section>
  );
}

/** Groups `options` immediately followed by `purchase` into one form block. */
function groupInfoModules(modules: ProductModule[]): (ProductModule | ProductModule[])[] {
  const groups: (ProductModule | ProductModule[])[] = [];
  for (let index = 0; index < modules.length; index += 1) {
    const module = modules[index];
    const next = modules[index + 1];
    if (module.type === "options" && next?.type === "purchase") {
      groups.push([module, next]);
      index += 1;
    } else groups.push(module);
  }
  return groups;
}

function ProductInfo({
  product,
  selectedVariant,
  modules,
}: {
  product: ProductData;
  selectedVariant: ProductVariant | null;
  modules: ProductModule[];
}) {
  const [quantity, setQuantity] = useState(1);
  const purchase = (
    <AddToCart
      product={product}
      quantity={quantity}
      setQuantity={setQuantity}
      selectedVariant={selectedVariant}
    />
  );

  const renderModule = (module: ProductModule) => {
    switch (module.type) {
      case "summary":
        return (
          <div key="summary">
            <ProductSummary product={product} selectedVariant={selectedVariant} />
            <span className="sr-only" aria-live="polite" id="inventory-status" />
          </div>
        );
      case "excerpt":
        return product.description ? (
          <div key="excerpt" className="type-body-sm text-on-surface-secondary leading-relaxed">
            {product.description}
          </div>
        ) : null;
      case "options":
        return (
          <div key="options" data-product-options>
            <VariantOptions product={product} swatches={module.swatches} />
          </div>
        );
      case "purchase":
        return (
          <div key="purchase" data-product-form>
            <span className="sr-only" aria-live="polite" data-add-to-cart-status />
            {purchase}
          </div>
        );
      case "details":
        return <ProductDetailsAccordion key="details" product={product} title={module.title} />;
      case "dimensions":
        return (
          <FactList
            key="dimensions"
            id="product-dimensions"
            title={module.title ?? "Dimensions"}
            lines={metafieldLines(product.dimensions)}
          />
        );
      case "bulk-quote":
        return (
          <aside
            key="bulk-quote"
            data-product-module="bulk-quote"
            className="border-border rounded-card border p-5"
            aria-labelledby="bulk-quote-heading"
          >
            <h2 id="bulk-quote-heading" className="type-heading-sm text-on-surface">
              {module.title}
            </h2>
            {module.description ? (
              <p className="text-on-surface-secondary mt-2 text-sm">{module.description}</p>
            ) : null}
            <ButtonLink to={module.actionUrl} variant="outline" size="md" className="mt-4">
              {module.actionLabel}
            </ButtonLink>
          </aside>
        );
      default:
        return null;
    }
  };

  return (
    <div className="flex flex-col gap-6 md:sticky md:top-8 md:self-start">
      {groupInfoModules(modules).map((group) =>
        Array.isArray(group) ? (
          <div key="form" data-product-form>
            <span className="sr-only" aria-live="polite" data-add-to-cart-status />
            <VariantOptions
              product={product}
              swatches={group[0]!.type === "options" ? group[0]!.swatches : "auto"}
            />
            {purchase}
          </div>
        ) : (
          renderModule(group)
        ),
      )}
    </div>
  );
}

function ProductPageContent({
  product,
  layout,
}: {
  product: ProductData;
  layout: Route.ComponentProps["loaderData"]["layout"];
}) {
  const { selectedVariant } = useProductForm();
  const gallery = layout.modules.find((module) => module.type === "gallery");

  return (
    <PageContainer as="section" className="pb-4">
      <div className="product-grid mb-16 grid grid-cols-1 gap-6 md:gap-12">
        <ProductGallery
          product={product}
          selectedVariant={selectedVariant}
          style={gallery?.type === "gallery" ? gallery.style : "grid"}
        />
        <ProductInfo
          product={product}
          selectedVariant={selectedVariant}
          modules={withVariantOptions(
            productInfoModules(layout),
            product.options.some((option) => option.optionValues.length > 1),
          )}
        />
      </div>
    </PageContainer>
  );
}

function RelatedProducts({ products, title }: { products: RelatedProduct[]; title?: string }) {
  if (products.length === 0) return null;

  return (
    <Section spacing="none" container="none" className="py-4" aria-labelledby="related-products-heading">
      <PageContainer className="border-border border-t pt-12">
        <h2 id="related-products-heading" className="type-heading-xl mb-8">
          {title ?? "More products"}
        </h2>
        <div className="contain-paint">
          <Grid
            as="ul"
            role="list"
            columns={4}
            gap="0.25rem 2.5rem"
            className="m-0 list-none p-0"
          >
            {products.map((product) => (
              <li key={product.handle}>
                <ProductCard product={product} />
              </li>
            ))}
          </Grid>
        </div>
      </PageContainer>
    </Section>
  );
}

function ProductFullWidthModule({
  module,
  product,
  relatedProducts,
}: {
  module: ProductModule;
  product: ProductData;
  relatedProducts: RelatedProduct[];
}) {
  switch (module.type) {
    case "related":
      return <RelatedProducts products={relatedProducts} title={module.title} />;
    case "specs": {
      const lines = metafieldLines(product.specifications);
      if (!lines.length) return null;
      return (
        <PageContainer className="py-8">
          <FactList id="product-specifications" title={module.title ?? "Specifications"} lines={lines} />
        </PageContainer>
      );
    }
    case "reviews": {
      // Only Shopify review-provider metafields count; nothing is synthesised.
      const summary = parseReviewSummary(product.reviewRating?.value, product.reviewCount?.value);
      if (!summary) return null;
      return (
        <PageContainer className="py-8" data-product-module="reviews">
          <h2 className="type-heading-lg mb-3">{module.title ?? "Reviews"}</h2>
          <Rating
            value={summary.value}
            max={summary.scaleMax}
            count={summary.count}
            label={`Rated ${summary.value} out of ${summary.scaleMax} from ${summary.count} reviews`}
            readOnly
          />
        </PageContainer>
      );
    }
    case "room-scene":
      return (
        <Section spacing="md" container="wide" data-product-module="room-scene" aria-label={module.title ?? module.imageAlt}>
          <Image
            src={module.image}
            alt={module.imageAlt}
            ratio="wide"
            radius="lg"
            sizes="100vw"
            caption={
              module.title || module.description ? (
                <>
                  {module.title ? <strong className="text-on-surface block text-base">{module.title}</strong> : null}
                  {module.description}
                </>
              ) : undefined
            }
          />
        </Section>
      );
    case "lookbook":
      return (
        <Section
          spacing="md"
          container="wide"
          heading={module.title}
          data-product-module="lookbook"
        >
          <Grid as="ul" role="list" columns={3} className="m-0 list-none grid-cols-2 p-0 md:grid-cols-3">
            {module.images.map((image) => (
              <li key={image.image}>
                <Image src={image.image} alt={image.imageAlt} ratio="portrait" radius="md" sizes="(min-width: 768px) 33vw, 50vw" />
              </li>
            ))}
          </Grid>
        </Section>
      );
    default:
      return null;
  }
}

export default function ProductRoute({ loaderData }: Route.ComponentProps) {
  const { product, relatedProducts, layout } = loaderData;
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <ProductProvider
      product={product}
      onSelect={(result) => {
        const url = toRouterLocation(
          variantUrl(
            product,
            result.selectedOptions,
            result.selectedVariant?.product?.handle,
            new URLSearchParams(location.search),
          ),
        );
        void navigate(url, {
          replace: true,
          preventScrollReset: true,
          ...(result.status === "resolved" ? { defaultShouldRevalidate: false } : {}),
        });
      }}
    >
      <ProductViewedTracker product={product} />
      <RecentlyViewedTracker handle={product.handle} />
      <main className="flex-1" id="main-content" tabIndex={-1}>
        <ProductPageContent product={product} layout={layout} />
        {productFullWidthModules(layout).map((module, index) => (
          <ProductFullWidthModule
            key={`${module.type}-${index}`}
            module={module}
            product={product}
            relatedProducts={relatedProducts}
          />
        ))}
      </main>
    </ProductProvider>
  );
}
