import { expect, test } from "bun:test";
import { shouldUseMockShop } from "../../apps/storefront/app/lib/shop";
import { PRODUCTS_QUERY } from "../../packages/commerce/src";
import {
  readGraphqlData,
  readMutationPayload,
} from "../../packages/commerce-core/src/graphql";
test("production requires real credentials unless demo explicitly selected", () => {
  expect(() =>
    shouldUseMockShop(
      { PUBLIC_STORE_DOMAIN: "client.myshopify.com" },
      "production",
    ),
  ).toThrow();
  expect(shouldUseMockShop({ MOCK_SHOP: "1" }, "production")).toBe(true);
  expect(
    shouldUseMockShop(
      {
        PUBLIC_STORE_DOMAIN: "client.myshopify.com",
        PRIVATE_STOREFRONT_API_TOKEN: "test",
      },
      "production",
    ),
  ).toBe(false);
  expect(shouldUseMockShop({}, "development")).toBe(true);
});
test("native query selects an available variant instead of only the first variant", () => {
  expect(PRODUCTS_QUERY).toContain("selectedOrFirstAvailableVariant");
  expect(PRODUCTS_QUERY).not.toContain("variants(first: 1)");
});
test("GraphQL errors never turn into a missing product or apparent mutation success", () => {
  expect(() =>
    readGraphqlData({
      data: { product: null },
      errors: [{ message: "upstream failed" }],
    }),
  ).toThrow();
  expect(readGraphqlData({ data: { product: null } })).toEqual({
    product: null,
  });
  expect(() =>
    readMutationPayload(
      {
        data: { save: { product: null, userErrors: [{ message: "Denied" }] } },
      },
      "save",
    ),
  ).toThrow("Denied");
  expect(
    readMutationPayload(
      { data: { save: { product: { id: "1" }, userErrors: [] } } },
      "save",
    ).product.id,
  ).toBe("1");
});
