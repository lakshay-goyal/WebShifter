/** Normalize current Shopify variant facts; editorial/measurement assertions retain their dates. */
import { unauthenticated } from "../../shopify.server";
import {
  PinterestConnectionFactory,
  verifyPinterestBearerToken,
} from "./pinterest-agent-connection-and-api-client.server";
import { PinterestWorkspaceRepository } from "./pinterest-workspace-repository.server";
import type { PinterestProfile } from "./pinterest-plugin-contracts";
const PINTEREST_VARIANT_FIELDS = `id title price inventoryQuantity availableForSale inventoryPolicy
   selectedOptions{name value} image{url width height}`;
export const PINTEREST_PRODUCT_CATALOG_QUERY = `#graphql
query PinterestMerchantCatalog($after:String){
 shop { currencyCode }
 products(first:100,after:$after,query:"status:active") {
  nodes { id title handle vendor productType onlineStoreUrl featuredImage {url width height}
   variants(first:100){nodes{${PINTEREST_VARIANT_FIELDS}} pageInfo{hasNextPage endCursor}}
  } pageInfo{hasNextPage endCursor}
 }
}`;
export const PINTEREST_PRODUCT_VARIANTS_QUERY = `#graphql
query PinterestProductVariants($id:ID!,$after:String){
 product(id:$id){ variants(first:100,after:$after){nodes{${PINTEREST_VARIANT_FIELDS}} pageInfo{hasNextPage endCursor}} }
}`;
/** Matches the agent's CatalogSnapshot bound; larger catalogs fail instead of truncating. */
export const PINTEREST_MAX_CATALOG_VARIANTS = 5000;
export type PinterestCatalogFeedOptions = {
  /** Headless (Hydrogen) storefront origin used when a product has no onlineStoreUrl. */
  storefrontBaseUrl?: string;
};
export function normalizePinterestStorefrontBaseUrl(value: unknown) {
  const text = String(value || "").trim();
  if (!text) return "";
  const url = new URL(text);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !["", "/"].includes(url.pathname)
  )
    throw Error("Use the storefront's https:// origin, without a path");
  return url.origin;
}
/** Variant availability: untracked or continue-selling variants are in stock. */
export function resolvePinterestVariantStock(variant: any): {
  inStock: boolean | null;
  quantity: number | null;
} {
  const quantity =
    typeof variant.inventoryQuantity === "number"
      ? Math.max(0, variant.inventoryQuantity)
      : null;
  if (typeof variant.availableForSale === "boolean")
    return { inStock: variant.availableForSale, quantity };
  if (variant.inventoryPolicy === "CONTINUE") return { inStock: true, quantity };
  return { inStock: quantity === null ? null : quantity > 0, quantity };
}
/** Merchant-entered facts only (vendor, selected options); bounded like the agent contract. */
export function buildPinterestVerifiedFacts(product: any, variant: any) {
  const facts: Record<string, string> = {};
  const add = (key: string, value: string) => {
    if (Object.keys(facts).length >= 20) return;
    const cleanKey = key.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 50);
    const cleanValue = value.replace(/\s+/g, " ").trim().slice(0, 200);
    if (cleanKey && cleanValue && !facts[cleanKey]) facts[cleanKey] = cleanValue;
  };
  if (product.vendor) add("brand", `Brand: ${String(product.vendor)}.`);
  for (const option of variant.selectedOptions || []) {
    const name = String(option?.name || "").trim();
    const value = String(option?.value || "").trim();
    if (!name || !value || name === "Title" || value === "Default Title") continue;
    add(`option_${name}`, `${name}: ${value}.`);
  }
  return facts;
}
export class PinterestStoreCatalogFeed {
  constructor(
    private admin: {
      graphql: (query: string, options?: any) => Promise<Response>;
    },
    private evidence: Record<string, any>,
    private clock: () => Date = () => new Date(),
    private options: PinterestCatalogFeedOptions = {},
  ) {}
  private async query(query: string, variables: Record<string, unknown>) {
    const response = await this.admin.graphql(query, { variables });
    const body = await response.json();
    if (!response.ok || body.errors || !body.data)
      throw Error("Shopify catalog access failed; no complete snapshot produced");
    return body.data;
  }
  private async allVariants(product: any) {
    const variants = [...product.variants.nodes];
    let pageInfo = product.variants.pageInfo;
    for (let page = 0; pageInfo?.hasNextPage; page++) {
      if (page >= 50 || !pageInfo.endCursor)
        throw Error("Variant pagination exceeded; no truncated snapshot produced");
      const data = await this.query(PINTEREST_PRODUCT_VARIANTS_QUERY, {
        id: product.id,
        after: pageInfo.endCursor,
      });
      if (!data.product?.variants?.pageInfo)
        throw Error("Shopify variant pagination failed; no complete snapshot produced");
      variants.push(...data.product.variants.nodes);
      pageInfo = data.product.variants.pageInfo;
    }
    return variants;
  }
  async collect(tenantId: string) {
    const products: any[] = [];
    let after: string | null = null;
    let currency = "";
    const base = normalizePinterestStorefrontBaseUrl(this.options.storefrontBaseUrl);
    for (let page = 0; ; page++) {
      if (page >= PINTEREST_MAX_CATALOG_VARIANTS / 100)
        throw Error("Catalog page cap exceeded; no truncated snapshot produced");
      const data = await this.query(PINTEREST_PRODUCT_CATALOG_QUERY, { after });
      if (!data.products?.pageInfo)
        throw Error("Shopify catalog access failed; no complete snapshot produced");
      currency = data.shop.currencyCode;
      for (const product of data.products.nodes) {
        const storefrontUrl =
          product.onlineStoreUrl ||
          (base && product.handle
            ? `${base}/products/${encodeURIComponent(product.handle)}`
            : "");
        for (const variant of await this.allVariants(product)) {
          if (products.length >= PINTEREST_MAX_CATALOG_VARIANTS)
            throw Error("Catalog cap exceeded; no truncated snapshot produced");
          const numericVariant = String(variant.id).split("/").pop()!;
          const id = `shopify_${numericVariant}`;
          const supplied = this.evidence.product_evidence?.[id] || {};
          const image = variant.image || product.featuredImage;
          if (!storefrontUrl || !image?.url) continue;
          const destination = new URL(storefrontUrl);
          destination.searchParams.set("variant", numericVariant);
          const stock = resolvePinterestVariantStock(variant);
          products.push({
            product_id: id,
            title: String(
              product.title +
                (variant.title !== "Default Title"
                  ? ` — ${variant.title}`
                  : ""),
            ).slice(0, 90),
            category: String(product.productType || "Uncategorized").slice(
              0,
              80,
            ),
            product_url: destination.toString(),
            image_url: image.url,
            price: variant.price,
            currency,
            stock_quantity: stock.quantity,
            in_stock: stock.inStock,
            image_rights_verified: supplied.image_rights_verified === true,
            landing_page_verified_at: supplied.landing_page_verified_at || null,
            image_width: image.width || null,
            image_height: image.height || null,
            verified_facts: buildPinterestVerifiedFacts(product, variant),
          });
        }
      }
      if (!data.products.pageInfo.hasNextPage) break;
      after = data.products.pageInfo.endCursor;
    }
    return buildPinterestSnapshotEnvelope(
      tenantId,
      products,
      this.evidence,
      this.clock().toISOString(),
    );
  }
}
export function buildPinterestSnapshotEnvelope(
  tenantId: string,
  products: any[],
  evidence: Record<string, any>,
  collectedAt: string,
) {
  return {
    tenant_id: tenantId,
    board_ids_by_category: evidence.board_ids_by_category || {},
    launch_setup_evidence: evidence.launch_setup_evidence || [],
    launch_catalog: {
      tenant_id: tenantId,
      collected_at: collectedAt,
      source: "shopify_plugin",
      products: products.map(
        ({
          stock_quantity,
          in_stock,
          image_rights_verified,
          landing_page_verified_at,
          verified_facts,
          ...product
        }) => ({
          ...product,
          in_stock:
            typeof in_stock === "boolean"
              ? in_stock
              : stock_quantity === null || stock_quantity === undefined
                ? null
                : stock_quantity > 0,
          image_rights_confirmed: image_rights_verified,
          verified_facts: verified_facts || {},
        }),
      ),
    },
    launch_research: evidence.launch_research || [],
    premium_snapshot: {
      tenant_id: tenantId,
      collected_at: collectedAt,
      // The premium contract is unchanged: launch-only fields stay out of its records.
      products: products.map(({ in_stock, verified_facts, ...product }) => product),
      keywords: evidence.keywords || [],
      performance: evidence.performance || [],
      orders: evidence.orders || [],
      orders_coverage_complete: evidence.orders_coverage_complete === true,
      setup_evidence: evidence.setup_evidence || {},
    },
  };
}
export async function loadPinterestSnapshotFeed({
  request,
}: {
  request: Request;
}) {
  const url = new URL(request.url);
  const shop = url.searchParams.get("shop") || "";
  const profile = url.searchParams.get("profile") as PinterestProfile;
  if (!["launch", "premium"].includes(profile))
    throw new Response("Unknown profile", { status: 400 });
  let connection;
  try {
    connection = await new PinterestConnectionFactory().requireForShop(shop, profile);
  } catch {
    throw new Response("Forbidden", { status: 403 });
  }
  if (!verifyPinterestBearerToken(request, connection.feedToken))
    throw new Response("Forbidden", { status: 403 });
  const workspace = new PinterestWorkspaceRepository(shop);
  const settings = await workspace.settings(profile);
  if (!settings.enabled)
    throw new Response("Pinterest feed disabled", { status: 403 });
  const { admin } = await unauthenticated.admin(shop);
  const envelope: any = await new PinterestStoreCatalogFeed(
    admin,
    await workspace.evidence(),
    undefined,
    { storefrontBaseUrl: settings.storefrontBaseUrl },
  ).collect(connection.tenantId);
  if (profile === "launch") delete envelope.premium_snapshot;
  else {
    delete envelope.launch_catalog;
    delete envelope.launch_research;
    delete envelope.launch_setup_evidence;
  }
  return Response.json(envelope, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
