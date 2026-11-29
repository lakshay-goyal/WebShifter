import { describe, expect, test } from "bun:test";

import { canonicalHref, collectionIndexing, jsonLdHtml } from "./seo";

describe("seo helpers", () => {
  test("canonical drops the trailing slash and query", () => {
    expect(canonicalHref("https://x.com", "/collections/a/")).toBe("https://x.com/collections/a");
  });
  test("json-ld cannot close the script tag", () => {
    expect(jsonLdHtml({ a: "</script>" }).__html).not.toContain("</script>");
  });
  test("facets canonicalize to the plain collection", () => {
    expect(collectionIndexing("https://x.com", "/collections/x", "?filter.v.price.gte=10&sort_by=price-ascending"))
      .toEqual({ canonical: "https://x.com/collections/x", robots: "noindex, follow" });
  });
  test("cursor pages are self-canonical", () => {
    expect(collectionIndexing("https://x.com", "/collections/x", "?after=abc"))
      .toEqual({ canonical: "https://x.com/collections/x?after=abc", robots: "noindex, follow" });
  });
  test("plain collection has no robots meta", () => {
    expect(collectionIndexing("https://x.com", "/collections/x", "").robots).toBeNull();
  });
});
