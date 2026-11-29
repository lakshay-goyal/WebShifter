import { shopifyServerMock } from "../support/shopify-server-mock";
import { describe, expect, test, mock } from "bun:test";
import {
  PinterestConnectionFactory,
  PinterestAgentApiClient,
  verifyPinterestBearerToken,
} from "../../apps/admin/app/features/pinterest-engine/pinterest-agent-connection-and-api-client.server";
import {
  buildPinterestCommand,
  validatePinterestEvidenceInput,
} from "../../apps/admin/app/features/pinterest-engine/pinterest-plugin-contracts";
// The engine owns no operation catalog; plugin catalogs are covered in tests/pinterest-agent{,-premium}.
const approvalOperations = [
  { id: "approve-pin", label: "Approve selected Pin", fields: ["identifier", "publish_at", "expires_at"], confirm: true },
];
const reviewOperations = [{ id: "review", label: "Run growth review", fields: ["cadence"] }];
const binding = {
  tenant_id: "merchant-one",
  base_url: "https://agent.example",
  viewer_token_env: "VIEW",
  operator_token_env: "OPER",
  feed_token_env: "FEED",
  worker_token_env: "WORK",
};
const environment = {
  PINTEREST_AGENT_CONNECTIONS_JSON: JSON.stringify({
    "one.myshopify.com": { launch: binding },
  }),
  VIEW: "v".repeat(40),
  OPER: "o".repeat(40),
  FEED: "f".repeat(40),
  WORK: "w".repeat(40),
};
const connection = () =>
  new PinterestConnectionFactory(environment).require(
    "one.myshopify.com",
    "launch",
  );
test("fixed verified shop selects a distinct server credential binding", () => {
  expect(connection().tenantId).toBe("merchant-one");
  expect(
    new PinterestConnectionFactory(environment).resolve(
      "two.myshopify.com",
      "launch",
    ),
  ).toBeNull();
  expect(() =>
    new PinterestConnectionFactory({
      ...environment,
      OPER: environment.VIEW,
    }).require("one.myshopify.com", "launch"),
  ).toThrow();
});
test("unsafe origins and reused tenant installations are rejected", () => {
  for (const base_url of [
    "http://agent.example",
    "https://user:secret@agent.example",
    "https://agent.example/other",
    "https://agent.example/?token=secret",
  ]) {
    const env = {
      ...environment,
      PINTEREST_AGENT_CONNECTIONS_JSON: JSON.stringify({
        "one.myshopify.com": { launch: { ...binding, base_url } },
      }),
    };
    expect(() =>
      new PinterestConnectionFactory(env).require(
        "one.myshopify.com",
        "launch",
      ),
    ).toThrow();
  }
  const env = {
    ...environment,
    PINTEREST_AGENT_CONNECTIONS_JSON: JSON.stringify({
      "one.myshopify.com": { launch: binding },
      "two.myshopify.com": { launch: binding },
    }),
  };
  expect(() =>
    new PinterestConnectionFactory(env).require("one.myshopify.com", "launch"),
  ).toThrow();
});
test("viewer and command credentials never cross role boundaries", async () => {
  const calls: any[] = [];
  const client = new PinterestAgentApiClient(
    connection(),
    async (url, init) => {
      calls.push({ url, init });
      return Response.json(
        init?.method === "GET"
          ? { tenant_id: "merchant-one", mode: "launch" }
          : { ok: true, result: {} },
      );
    },
  );
  await client.dashboard();
  await client.command("prepare", { actor: "owner" }, "command_identity_1234");
  expect(calls[0].init.headers.Authorization).toBe(
    "Bearer " + environment.VIEW,
  );
  expect(calls[1].init.headers.Authorization).toBe(
    "Bearer " + environment.OPER,
  );
  expect(calls[1].init.headers["Idempotency-Key"]).toBe(
    "command_identity_1234",
  );
  expect(calls[1].init.redirect).toBe("error");
  expect(String(calls[1].url)).toContain(
    "/v1/tenants/merchant-one/commands/prepare",
  );
});
test("service identity mismatch and interrupted commands never invent success", async () => {
  const client = new PinterestAgentApiClient(connection(), async () =>
    Response.json({ tenant_id: "other", mode: "launch" }),
  );
  await expect(client.dashboard()).rejects.toThrow();
  const interrupted = new PinterestAgentApiClient(connection(), async () => {
    throw Error("private-provider-body");
  });
  await expect(
    interrupted.command("publish-pin", {}, "command_identity_4321"),
  ).rejects.toThrow("Refresh status");
});
test("individually selected publication requires confirmation and timezone", () => {
  expect(() =>
    buildPinterestCommand(
      approvalOperations,
      "approve-pin",
      { identifier: "abc" },
      "owner",
    ),
  ).toThrow();
  const payload = buildPinterestCommand(
    approvalOperations,
    "approve-pin",
    {
      identifier: "abc",
      confirm: "yes",
      publish_at: "2026-12-01T10:00:00Z",
      expires_at: "2026-12-02T10:00:00Z",
      tenant_id: "other",
      actor: "forged",
    },
    "verified-owner",
  );
  expect(payload.actor).toBe("verified-owner");
  expect(payload.tenant_id).toBeUndefined();
  expect(() =>
    buildPinterestCommand(approvalOperations, "review", {}, "owner"),
  ).toThrow();
  expect(() =>
    buildPinterestCommand(reviewOperations, "review", { cadence: "hourly" }, "owner"),
  ).toThrow();
});
test("evidence imports cannot mutate credentials or live sending policy", () => {
  expect(() =>
    validatePinterestEvidenceInput({ live_publication_enabled: true }),
  ).toThrow();
  const evidence = {
    performance: [{ observed_at: "2026-01-01T00:00:00Z" }],
    orders_coverage_complete: false,
  };
  expect(validatePinterestEvidenceInput(evidence)).toEqual(evidence);
  expect(
    verifyPinterestBearerToken(
      new Request("https://shop.example", {
        headers: { Authorization: "Bearer " + environment.FEED },
      }),
      environment.FEED,
    ),
  ).toBe(true);
  expect(
    verifyPinterestBearerToken(
      new Request("https://shop.example"),
      environment.FEED,
    ),
  ).toBe(false);
});
mock.module("../../apps/admin/app/shopify.server", () => shopifyServerMock({
  unauthenticated: { admin: async () => ({}) },
}));
const { PinterestStoreCatalogFeed } = await import(
  "../../apps/admin/app/features/pinterest-engine/pinterest-store-catalog-feed.server"
);
const product = {
  id: "gid://shopify/Product/10",
  title: "Oak table",
  productType: "Furniture",
  onlineStoreUrl: "https://store.example/products/table",
  featuredImage: {
    url: "https://cdn.example/table.jpg",
    width: 1000,
    height: 1500,
  },
  variants: {
    nodes: [
      {
        id: "gid://shopify/ProductVariant/11",
        title: "Default Title",
        price: "20.00",
        inventoryQuantity: null,
        image: null,
      },
    ],
    pageInfo: { hasNextPage: false },
  },
};
test("catalog feed uses observed Shopify facts and preserves unknown stock and historical metrics", async () => {
  const admin = {
    graphql: async () =>
      Response.json({
        data: {
          shop: { currencyCode: "USD" },
          products: { nodes: [product], pageInfo: { hasNextPage: false } },
        },
      }),
  };
  const result = await new PinterestStoreCatalogFeed(admin, {
    product_evidence: { shopify_11: { image_rights_verified: true } },
    performance: [{ observed_at: "2026-01-01T00:00:00Z" }],
  }).collect("merchant-one");
  expect(result.launch_catalog.products[0].in_stock).toBeNull();
  expect(result.premium_snapshot.products[0].stock_quantity).toBeNull();
  expect(result.premium_snapshot.products[0].price).toBe("20.00");
  expect(result.premium_snapshot.performance[0].observed_at).toBe(
    "2026-01-01T00:00:00Z",
  );
  expect(result.premium_snapshot.orders_coverage_complete).toBe(false);
  expect(result.launch_catalog.products[0].product_url).toContain("variant=11");
});
test("unpaginated variants or GraphQL errors fail instead of claiming a complete feed", async () => {
  for (const body of [
    { errors: [{ message: "forbidden" }] },
    {
      data: {
        shop: { currencyCode: "USD" },
        products: {
          nodes: [
            {
              ...product,
              variants: { nodes: [], pageInfo: { hasNextPage: true } },
            },
          ],
          pageInfo: { hasNextPage: false },
        },
      },
    },
  ]) {
    await expect(
      new PinterestStoreCatalogFeed(
        { graphql: async () => Response.json(body) },
        {},
      ).collect("merchant-one"),
    ).rejects.toThrow();
  }
});
