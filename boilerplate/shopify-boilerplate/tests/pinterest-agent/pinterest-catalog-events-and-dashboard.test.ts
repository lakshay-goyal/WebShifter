import { shopifyServerMock } from "../support/shopify-server-mock";
import { expect, mock, test } from "bun:test";
import React from "../../apps/admin/node_modules/react";
import { renderToString } from "../../apps/admin/node_modules/react-dom/server";
import { PinterestConnectionFactory } from "../../apps/admin/app/features/pinterest-agent/pinterest-agent-connection-and-api-client.server";
import { pinterestOperations } from "../../apps/admin/app/features/pinterest-agent/pinterest-plugin-contracts";

// Export both names so later files that re-mock this module link cleanly in one run.
mock.module("../../apps/admin/app/shopify.server", () => shopifyServerMock({
  authenticate: { admin: async () => ({}), webhook: async () => ({}) },
  unauthenticated: { admin: async () => ({}) },
}));
const {
  PinterestStoreCatalogFeed,
  normalizePinterestStorefrontBaseUrl,
  resolvePinterestVariantStock,
} = await import(
  "../../apps/admin/app/features/pinterest-agent/pinterest-store-catalog-feed.server"
);
const { buildPinterestProductEvent, forwardPinterestProductWebhook } =
  await import(
    "../../apps/admin/app/features/pinterest-agent/pinterest-product-event-forwarder.server"
  );
const {
  PinterestServiceStatusView,
  PinterestPublicationJobsView,
  PinterestAnalyticsView,
} = await import(
  "../../apps/admin/app/features/pinterest-agent/PinterestAgentDashboardPage"
);

const variant = (id: number, extra: Record<string, unknown> = {}) => ({
  id: `gid://shopify/ProductVariant/${id}`,
  title: "Default Title",
  price: "20.00",
  inventoryQuantity: 0,
  availableForSale: true,
  inventoryPolicy: "DENY",
  selectedOptions: [{ name: "Title", value: "Default Title" }],
  image: null,
  ...extra,
});
const product = (id: number, variants: any[], extra: Record<string, unknown> = {}) => ({
  id: `gid://shopify/Product/${id}`,
  title: `Oak table ${id}`,
  handle: `oak-table-${id}`,
  vendor: "Example Home",
  productType: "Furniture",
  onlineStoreUrl: `https://store.example/products/oak-table-${id}`,
  featuredImage: { url: "https://cdn.shopify.com/t.jpg", width: 1000, height: 1500 },
  variants: { nodes: variants, pageInfo: { hasNextPage: false, endCursor: null } },
  ...extra,
});
const page = (nodes: any[], hasNextPage = false, endCursor: string | null = null) =>
  Response.json({
    data: {
      shop: { currencyCode: "USD" },
      products: { nodes, pageInfo: { hasNextPage, endCursor } },
    },
  });

test("untracked or continue-selling inventory is in stock; unknown stays unknown", () => {
  expect(resolvePinterestVariantStock({ inventoryQuantity: 0, availableForSale: true }).inStock).toBe(true);
  expect(resolvePinterestVariantStock({ inventoryQuantity: 0, availableForSale: false }).inStock).toBe(false);
  expect(resolvePinterestVariantStock({ inventoryQuantity: null, inventoryPolicy: "CONTINUE" }).inStock).toBe(true);
  expect(resolvePinterestVariantStock({ inventoryQuantity: null }).inStock).toBeNull();
});

test("feed sends verified facts from product data and keeps premium records unchanged", async () => {
  const admin = {
    graphql: async () =>
      page([
        product(1, [
          variant(11, {
            title: "Natural",
            selectedOptions: [{ name: "Finish", value: "Natural" }],
          }),
        ]),
      ]),
  };
  const result = await new PinterestStoreCatalogFeed(admin, {}).collect("merchant-one");
  const [launch] = result.launch_catalog.products;
  expect(launch.in_stock).toBe(true);
  expect(launch.verified_facts).toEqual({
    brand: "Brand: Example Home.",
    option_finish: "Finish: Natural.",
  });
  expect(result.premium_snapshot.products[0].verified_facts).toBeUndefined();
  expect(result.premium_snapshot.products[0].in_stock).toBeUndefined();
});

test("feed paginates beyond 500 variants and through per-product variant pages", async () => {
  let calls = 0;
  const admin = {
    graphql: async (query: string, options: any) => {
      calls++;
      if (query.includes("PinterestProductVariants"))
        return Response.json({
          data: {
            product: {
              variants: {
                nodes: [variant(99999)],
                pageInfo: { hasNextPage: false, endCursor: null },
              },
            },
          },
        });
      const index = Number(options.variables.after || 0);
      const nodes = Array.from({ length: 100 }, (_, offset) => {
        const id = index * 100 + offset + 1;
        return product(id, [variant(id * 10)]);
      });
      if (index === 0)
        nodes[0].variants.pageInfo = { hasNextPage: true, endCursor: "v1" };
      return page(nodes, index < 6, String(index + 1));
    },
  };
  const result = await new PinterestStoreCatalogFeed(admin, {}).collect("merchant-one");
  expect(result.launch_catalog.products.length).toBe(701);
  expect(result.launch_catalog.products.some((item: any) => item.product_id === "shopify_99999")).toBe(true);
  expect(calls).toBe(8);
});

test("headless products use the configured storefront base URL", async () => {
  const admin = {
    graphql: async () => page([product(5, [variant(55)], { onlineStoreUrl: null })]),
  };
  const skipped = await new PinterestStoreCatalogFeed(admin, {}).collect("merchant-one");
  expect(skipped.launch_catalog.products).toEqual([]);
  const headless = await new PinterestStoreCatalogFeed(admin, {}, undefined, {
    storefrontBaseUrl: "https://shop.example.com/",
  }).collect("merchant-one");
  expect(headless.launch_catalog.products[0].product_url).toBe(
    "https://shop.example.com/products/oak-table-5?variant=55",
  );
  for (const bad of ["http://shop.example.com", "https://shop.example.com/path", "https://u:p@x.example"])
    expect(() => normalizePinterestStorefrontBaseUrl(bad)).toThrow();
  expect(normalizePinterestStorefrontBaseUrl("")).toBe("");
});

test("products/update payloads map to canonical product events", () => {
  const base = { status: "active", updated_at: "2026-11-28T10:00:00Z" };
  const updated = buildPinterestProductEvent("webhook-0001-abcd", {
    ...base,
    variants: [{ id: 11, inventory_management: null, inventory_quantity: 0 }],
  });
  expect(updated).toEqual({
    event_id: "shopify:webhook-0001-abcd",
    type: "product.updated",
    product_ids: ["shopify_11"],
    occurred_at: "2026-11-28T10:00:00.000Z",
    source: "shopify_products_update",
  });
  expect(
    buildPinterestProductEvent("webhook-0002-abcd", {
      ...base,
      variants: [{ id: 12, inventory_management: "shopify", inventory_policy: "deny", inventory_quantity: 0 }],
    })?.type,
  ).toBe("product.out_of_stock");
  expect(
    buildPinterestProductEvent("webhook-0003-abcd", { status: "archived", variants: [{ id: 13 }] })?.type,
  ).toBe("product.deleted");
  expect(buildPinterestProductEvent("webhook-0004-abcd", { variants: [] })).toBeNull();
});

const environment = {
  PINTEREST_AGENT_CONNECTIONS_JSON: JSON.stringify({
    "one.myshopify.com": {
      launch: {
        tenant_id: "merchant-one",
        base_url: "https://agent.example",
        viewer_token_env: "VIEW",
        operator_token_env: "OPER",
        feed_token_env: "FEED",
        worker_token_env: "WORK",
      },
    },
  }),
  VIEW: "v".repeat(40),
  OPER: "o".repeat(40),
  FEED: "f".repeat(40),
  WORK: "w".repeat(40),
};

test("webhook forwarding is opt-in, authenticated and never throws", async () => {
  const calls: any[] = [];
  const transport = (async (url: any, init: any) => {
    calls.push({ url: String(url), init });
    return Response.json({ accepted: true });
  }) as typeof fetch;
  const payload = { status: "active", variants: [{ id: 11 }] };
  const connections = new PinterestConnectionFactory(environment);
  const disabled = await forwardPinterestProductWebhook("one.myshopify.com", "webhook-0005-abcd", payload, {
    connections,
    workspace: () => ({ settings: async () => ({ enabled: false, automaticReviews: false }) }),
    transport,
  });
  expect(disabled.forwarded).toBe(false);
  expect(calls).toEqual([]);
  const enabled = { settings: async () => ({ enabled: true, automaticReviews: false }) };
  const sent = await forwardPinterestProductWebhook("one.myshopify.com", "webhook-0006-abcd", payload, {
    connections,
    workspace: () => enabled,
    transport,
  });
  expect(sent.forwarded).toBe(true);
  expect(calls[0].url).toBe("https://agent.example/v1/tenants/merchant-one/events/product");
  expect(calls[0].init.headers.Authorization).toBe("Bearer " + environment.OPER);
  expect(JSON.parse(calls[0].init.body).product_ids).toEqual(["shopify_11"]);
  const failing = await forwardPinterestProductWebhook("one.myshopify.com", "webhook-0007-abcd", payload, {
    connections,
    workspace: () => enabled,
    transport: (async () => {
      throw Error("network");
    }) as unknown as typeof fetch,
  });
  expect(failing).toEqual({ forwarded: false, reason: "unavailable" });
});

test("launch operations include scheduler opt-in and live-Pin actions with confirmation", () => {
  const ids = Object.fromEntries(pinterestOperations.launch.map((item: any) => [item.id, item]));
  expect(ids["enable-scheduler"].confirm).toBe(true);
  expect(ids["apply-live-action"].fields).toEqual(["identifier"]);
  expect(pinterestOperations.premium.some((item: any) => item.id === "enable-scheduler")).toBe(false);
});

test("dashboard renders readable status, job and analytics tables with a raw disclosure", () => {
  const remote = {
    summary: { drafts: 2, scheduled: 1, pending: 0, published: 3 },
    token_health: { status: "healthy", source: "oauth", access_expires_at: "2026-12-01T00:00:00Z" },
    scheduler: { enabled: true, last_heartbeat_at: "2026-11-28T10:00:00Z" },
  };
  const status = renderToString(React.createElement(PinterestServiceStatusView, { remote }));
  expect(status).toContain("<table");
  expect(status).toContain("healthy");
  expect(status.replaceAll("<!-- -->", "")).toContain("Automatic scheduled publishing: On");
  const jobs = renderToString(
    React.createElement(PinterestPublicationJobsView, {
      jobs: [
        {
          pin_id: "a".repeat(24),
          title: "Oak table",
          state: "rate_limited",
          next_attempt_at: "2026-11-28T11:00:00Z",
          approval: { scheduled_at: "2026-11-28T09:00:00Z" },
          outcome: { message: "Pinterest rate limit" },
        },
      ],
    }),
  );
  expect(jobs).toContain("rate_limited");
  expect(jobs).toContain("Raw data");
  const analytics = renderToString(
    React.createElement(PinterestAnalyticsView, {
      analytics: { coverage: "pinterest_api_organic", impressions: 200, saves: 5, outbound_clicks: 11, pins: [] },
    }),
  );
  expect(analytics).toContain("200");
  const none = renderToString(React.createElement(PinterestAnalyticsView, { analytics: { coverage: "none" } }));
  expect(none).toContain("unknown values stay unknown");
});
