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
import { useEffect, useMemo, useState, type MouseEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";

import { ProductCard, PRODUCT_CARD_FRAGMENT } from "~/components/ProductCard";
import { ProductImagePlaceholder } from "~/components/ProductImagePlaceholder";
import { ProductPrice } from "~/components/ProductPrice";
import { RecentlyViewedTracker } from "~/components/sections/recently-viewed-section";
import { ButtonAnchor, ButtonLink, PageContainer } from "~/components/ui";
import { ArcGlyph } from "~/signature/motifs";
import { PlinthRail } from "~/signature/PlinthRail";
import { ProductStage } from "~/signature/ProductStage";
import { ProductStory } from "~/signature/ProductStory";
import { deliveryLine, metafieldList, modelCode, rangeSurface, specValue } from "~/signature/range-facts";
import { openCartDrawer } from "~/lib/cart-drawer";
import { envContext } from "~/lib/env";
import { isProvisionalPrice } from "~/lib/money";
import { ProductProvider, useProductForm } from "~/lib/product";
import { describeProductEnquiry, type ProductEnquiry } from "~/lib/product-enquiry";
import { isPrototypeCatalogEnabled } from "~/lib/prototype-catalog/prototype-catalog-activation";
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
        productType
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
        # "provisional" marks a placeholder price that renders "Price on request".
        priceStatus: metafield(namespace: "custom", key: "price_status") {
          value
        }
        # Caramel-arc story, buy-box facts and the honest placeholder.
        specialFeatures: metafield(namespace: "custom", key: "special_features") {
          value
        }
        aboutThisItem: metafield(namespace: "custom", key: "about_this_item") {
          value
        }
        recommendedUses: metafield(namespace: "custom", key: "recommended_uses") {
          value
        }
        colourFamily: metafield(namespace: "custom", key: "colour_family") {
          value
        }
        materialFamily: metafield(namespace: "custom", key: "material_family") {
          value
        }
        shippingSummary: metafield(namespace: "custom", key: "shipping_summary") {
          value
        }
        mediaStatus: metafield(namespace: "custom", key: "media_status") {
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

  const settings = context.get(settingsContext);
  const layout = parseProductLayout(settings.product_layout);
  const related = layout.modules.find((module) => module.type === "related");
  const productUrl = new URL(`/products/${data.product.handle}`, request.url).href;

  return {
    product: data.product,
    layout,
    // Merchant-published contact only; null hides the enquiry action.
    enquiry: describeProductEnquiry(settings, {
      title: data.product.title,
      sku: data.product.selectedOrFirstAvailableVariant?.sku,
      url: productUrl,
    }),
    // Prototype stock counts are placeholders: never turn them into urgency.
    inventoryIsPlaceholder: isPrototypeCatalogEnabled(context.get(envContext)),
    relatedProducts: data.products.nodes
      .filter((product) => product.handle !== data.product?.handle)
      .slice(0, related?.type === "related" ? related.limit : 4),
  };
}

type ProductData = Route.ComponentProps["loaderData"]["product"];
type ProductPageFacts = Pick<Route.ComponentProps["loaderData"], "enquiry" | "inventoryIsPlaceholder">;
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

type GalleryStyle = Extract<ProductModule, { type: "gallery" }>["style"];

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
  return (
    <div data-gallery-style={style} className="ca-gallery-wrap">
      <ProductStage
        title={product.title}
        code={modelCode(product)}
        productType={product.productType}
        images={style === "single" ? allImages.slice(0, 1) : allImages}
        mediaStatus={product.mediaStatus}
        features={metafieldList(product.specialFeatures)}
      />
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

  return (
    <div className="ca-buy-price" data-product-price>
      <ProductPrice
        price={price}
        compareAtPrice={selectedVariant?.compareAtPrice}
        priceStatus={product.priceStatus}
        showDiscount
        variant="standard"
        state={selectedVariant && !selectedVariant.availableForSale ? "unavailable" : "default"}
        className="ca-buy-price-value"
      />
    </div>
  );
}

function InventoryHint({
  selectedVariant,
  inventoryIsPlaceholder,
}: {
  selectedVariant: ProductVariant | null;
  inventoryIsPlaceholder: boolean;
}) {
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
  if (inventoryIsPlaceholder || quantity == null || quantity > 5) return null;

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
      {options
        // Shopify's single-variant placeholder ("Title: Default Title") is not a real choice.
        .filter((option) => !(option.values.length === 1 && option.values[0]?.name === "Default Title"))
        .map((option) => {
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
  enquiry,
}: {
  product: ProductData;
  quantity: number;
  setQuantity: (quantity: number) => void;
  selectedVariant: ProductVariant | null;
  enquiry: ProductEnquiry | null;
}) {
  const { options, register, formProps, errors, pending } = useProductForm();
  const addable = canAddToCart(product, options);
  const buttonText = addable ? "Add to cart" : selectedVariant ? "Sold out" : "Select options";
  const price = selectedVariant?.price ?? product.priceRange.minVariantPrice;
  const priceOnRequest = isProvisionalPrice(price, product.priceStatus);
  // With the price on request, enquiring is the primary action; Add to cart stays available.
  const enquiryFirst = priceOnRequest && enquiry !== null;
  const delivery = deliveryLine(product.shippingSummary?.value);

  return (
    <>
      <form {...formProps({ afterSubmit: openCartDrawer })}>
        <div className="ca-buy-qty">
          <QuantitySelector quantity={quantity} setQuantity={setQuantity} />
        </div>
        <input type="hidden" {...register("merchandiseId", {})} />
        {enquiryFirst ? <ProductEnquiryAction enquiry={enquiry} variant="primary" /> : null}
        <Button
          size="md"
          block
          variant={enquiryFirst ? "outline" : "primary"}
          className={enquiryFirst ? "mt-3" : undefined}
          {...register("addToCart", {})}
          disabled={!addable || pending}
          data-testid="add-to-cart"
        >
          {buttonText}
        </Button>
        {enquiry && !enquiryFirst ? (
          <div className="mt-3">
            <ProductEnquiryAction enquiry={enquiry} variant="outline" />
          </div>
        ) : null}
        {priceOnRequest ? (
          <p className="ca-buy-note" data-price-on-request-note>
            The price for this chair is confirmed on enquiry.
          </p>
        ) : null}
        {delivery ? (
          <p className="ca-buy-line" data-delivery-summary>
            <ArcGlyph /> {delivery}
          </p>
        ) : null}
      </form>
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

function ProductEnquiryAction({
  enquiry,
  variant,
}: {
  enquiry: ProductEnquiry;
  variant: "primary" | "outline";
}) {
  const external = enquiry.channel === "whatsapp";
  return (
    <ButtonAnchor
      href={enquiry.href}
      variant={variant}
      size="md"
      block
      data-testid="product-enquiry"
      data-enquiry-channel={enquiry.channel}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      {enquiry.label}
    </ButtonAnchor>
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
  facts,
}: {
  product: ProductData;
  selectedVariant: ProductVariant | null;
  facts: ProductPageFacts;
}) {
  const code = modelCode(product);
  const specifications = metafieldList(product.specifications);
  const colour = specValue(specifications, "Colour") ?? metafieldList(product.colourFamily).join(", ");
  const material = metafieldList(product.materialFamily).join(", ");
  return (
    <div className="ca-buy-summary">
      <p className="ca-kicker">
        {code ? <span className="ca-code">{code}</span> : null}
        {product.productType ? <span>{product.productType}</span> : null}
      </p>
      <h1 className="ca-pdp-title">{product.title}</h1>
      <PriceBlock product={product} selectedVariant={selectedVariant} />
      <InventoryHint
        selectedVariant={selectedVariant}
        inventoryIsPlaceholder={facts.inventoryIsPlaceholder}
      />
      {colour || material ? (
        <dl className="ca-buy-facts">
          {colour ? (
            <div>
              <dt>Colour</dt>
              <dd>{colour}</dd>
            </div>
          ) : null}
          {material ? (
            <div>
              <dt>Upholstery</dt>
              <dd>{material}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}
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
  facts,
}: {
  product: ProductData;
  selectedVariant: ProductVariant | null;
  modules: ProductModule[];
  facts: ProductPageFacts;
}) {
  const [quantity, setQuantity] = useState(1);
  const purchase = (
    <AddToCart
      product={product}
      quantity={quantity}
      setQuantity={setQuantity}
      selectedVariant={selectedVariant}
      enquiry={facts.enquiry}
    />
  );

  const renderModule = (module: ProductModule) => {
    switch (module.type) {
      case "summary":
        return (
          <div key="summary">
            <ProductSummary product={product} selectedVariant={selectedVariant} facts={facts} />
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
    <aside className="ca-buy" aria-label="Purchase options">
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
    </aside>
  );
}

function ProductPageContent({
  product,
  layout,
  facts,
}: {
  product: ProductData;
  layout: Route.ComponentProps["loaderData"]["layout"];
  facts: ProductPageFacts;
}) {
  const { selectedVariant } = useProductForm();
  const gallery = layout.modules.find((module) => module.type === "gallery");
  const range = product.productType;

  return (
    <section className="ca-pdp" data-surface={rangeSurface(range)} aria-label={product.title}>
      <div className="ca-wrap">
        <nav className="ca-crumbs" aria-label="Breadcrumb">
          <Link to="/">Home</Link>
          <span aria-hidden="true">/</span>
          <Link to="/collections">Ranges</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{modelCode(product) ?? product.title}</span>
        </nav>
      </div>
      <div className="ca-wrap ca-pdp-grid">
        <ProductGallery
          product={product}
          selectedVariant={selectedVariant}
          style={gallery?.type === "gallery" ? gallery.style : "grid"}
        />
        <ProductInfo
          product={product}
          selectedVariant={selectedVariant}
          facts={facts}
          modules={withVariantOptions(
            productInfoModules(layout),
            product.options.some((option) => option.optionValues.length > 1),
          )}
        />
      </div>
    </section>
  );
}

function RelatedProducts({ products, title }: { products: RelatedProduct[]; title?: string }) {
  if (products.length === 0) return null;
  return (
    <div aria-labelledby="related-products-heading" className="ca-related">
      <PlinthRail heading={title ?? "More products"} products={products} variant="rail" />
    </div>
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
  const { product, relatedProducts, layout, enquiry, inventoryIsPlaceholder } = loaderData;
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
        <ProductPageContent
          product={product}
          layout={layout}
          facts={{ enquiry, inventoryIsPlaceholder }}
        />
        <ProductStory
          code={modelCode(product)}
          features={metafieldList(product.specialFeatures)}
          about={metafieldList(product.aboutThisItem)}
          dimensions={metafieldList(product.dimensions)}
          specifications={metafieldList(product.specifications)}
          uses={metafieldList(product.recommendedUses)}
          images={product.images.nodes}
          // A merchant-placed dimensions/specs module owns that block instead.
          showDimensions={!layout.modules.some((module) => module.type === "dimensions")}
          showSpecs={!layout.modules.some((module) => module.type === "specs")}
        />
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
