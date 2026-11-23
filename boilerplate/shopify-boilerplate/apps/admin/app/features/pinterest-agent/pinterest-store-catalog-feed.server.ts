/** Normalize current Shopify variant facts; editorial/measurement assertions retain their dates. */
import { unauthenticated } from "../../shopify.server";
import {
  PinterestConnectionFactory,
  verifyPinterestBearerToken,
} from "./pinterest-agent-connection-and-api-client.server";
import { PinterestWorkspaceRepository } from "./pinterest-workspace-repository.server";
import type { PinterestProfile } from "./pinterest-plugin-contracts";
export const PINTEREST_PRODUCT_CATALOG_QUERY = `#graphql
query PinterestMerchantCatalog($after:String){
 shop { currencyCode }
 products(first:100,after:$after,query:"status:active") {
  nodes { id title productType onlineStoreUrl featuredImage {url width height}
   variants(first:100){nodes{id title price inventoryQuantity image{url width height}} pageInfo{hasNextPage}}
  } pageInfo{hasNextPage endCursor}
 }
}`;
export class PinterestStoreCatalogFeed {
  constructor(
    private admin: {
      graphql: (query: string, options?: any) => Promise<Response>;
    },
    private evidence: Record<string, any>,
    private clock: () => Date = () => new Date(),
  ) {}
  async collect(tenantId: string) {
    const products: any[] = [];
    let after: string | null = null;
    let currency = "";
    for (let page = 0; page < 5; page++) {
      const response = await this.admin.graphql(
        PINTEREST_PRODUCT_CATALOG_QUERY,
        { variables: { after } },
      );
      const body = await response.json();
      if (!response.ok || body.errors || !body.data?.products?.pageInfo)
        throw Error(
          "Shopify catalog access failed; no complete snapshot produced",
        );
      currency = body.data.shop.currencyCode;
      for (const product of body.data.products.nodes) {
        if (product.variants.pageInfo.hasNextPage)
          throw Error(
            "Catalog variant cap exceeded; configure a larger catalog adapter",
          );
        for (const variant of product.variants.nodes) {
          if (products.length >= 500)
            throw Error("Catalog cap exceeded; no truncated snapshot produced");
          const id = `shopify_${String(variant.id).split("/").pop()}`;
          const supplied = this.evidence.product_evidence?.[id] || {};
          const image = variant.image || product.featuredImage;
          if (!product.onlineStoreUrl || !image?.url) continue;
          const destination = new URL(product.onlineStoreUrl);
          destination.searchParams.set(
            "variant",
            String(variant.id).split("/").pop()!,
          );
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
            stock_quantity:
              typeof variant.inventoryQuantity === "number"
                ? Math.max(0, variant.inventoryQuantity)
                : null,
            image_rights_verified: supplied.image_rights_verified === true,
            landing_page_verified_at: supplied.landing_page_verified_at || null,
            image_width: image.width || null,
            image_height: image.height || null,
          });
        }
      }
      if (!body.data.products.pageInfo.hasNextPage) break;
      if (page === 4)
        throw Error(
          "Catalog page cap exceeded; no truncated snapshot produced",
        );
      after = body.data.products.pageInfo.endCursor;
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
          image_rights_verified,
          landing_page_verified_at,
          ...product
        }) => ({
          ...product,
          in_stock: stock_quantity === null ? null : stock_quantity > 0,
          image_rights_confirmed: image_rights_verified,
          verified_facts: {},
        }),
      ),
    },
    launch_research: evidence.launch_research || [],
    premium_snapshot: {
      tenant_id: tenantId,
      collected_at: collectedAt,
      products,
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
    connection = new PinterestConnectionFactory().require(shop, profile);
  } catch {
    throw new Response("Forbidden", { status: 403 });
  }
  if (!verifyPinterestBearerToken(request, connection.feedToken))
    throw new Response("Forbidden", { status: 403 });
  const workspace = new PinterestWorkspaceRepository(shop);
  if (!(await workspace.settings(profile)).enabled)
    throw new Response("Pinterest feed disabled", { status: 403 });
  const { admin } = await unauthenticated.admin(shop);
  const envelope: any = await new PinterestStoreCatalogFeed(
    admin,
    await workspace.evidence(),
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
