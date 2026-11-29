import { describe, expect, test } from "bun:test";

import { storefrontClientContext } from "~/lib/storefront";

import { loader } from "./sitemap-index";

function contextWith(data: unknown) {
  return { get: (key: unknown) => (key === storefrontClientContext ? { graphql: async () => ({ data }) } : undefined) };
}

describe("sitemap index", () => {
  test("lists one child sitemap per Shopify page", async () => {
    const response = await loader({
      context: contextWith({ products: { pagesCount: { count: 2 } } }),
      request: new Request("https://shop.test/sitemap.xml"),
      params: {},
    } as never);
    const xml = await response.text();
    expect(xml).toContain("https://shop.test/sitemap/products/1");
    expect(xml).toContain("https://shop.test/sitemap/products/2");
    expect(xml).toContain("https://shop.test/sitemap/static/1");
  });
});
