import { describe, expect, test } from "bun:test";
import {
  DEFAULT_COLLECTION_LAYOUT,
  parseCollectionLayout,
} from "./collection-layout";
import {
  DEFAULT_PRODUCT_LAYOUT,
  parseProductLayout,
  parseReviewSummary,
  productFullWidthModules,
  productInfoModules,
} from "./product-layout";
import { parseStoreSettings } from "./settings";

const doc = (modules: unknown[]) => JSON.stringify({ version: 1, modules });

describe("product layout", () => {
  test("blank reproduces the stock PDP order", () => {
    const layout = parseProductLayout("");
    expect(layout).toBe(DEFAULT_PRODUCT_LAYOUT);
    expect(productInfoModules(layout).map((module) => module.type)).toEqual([
      "summary",
      "excerpt",
      "options",
      "purchase",
      "details",
    ]);
    expect(productFullWidthModules(layout).map((module) => module.type)).toEqual(["related"]);
    expect(parseStoreSettings({}).product_layout).toBe("");
  });

  test("orders furniture-style modules and validates their content", () => {
    const layout = parseProductLayout(doc([
      { type: "gallery", style: "stack" },
      { type: "summary" },
      { type: "options", swatches: "pill" },
      { type: "purchase" },
      { type: "dimensions", title: "Dimensions" },
      { type: "bulk-quote", title: "Fitting out an office?", actionLabel: "Request a quote", actionUrl: "/pages/contact" },
      { type: "room-scene", image: "https://cdn.shopify.com/room.jpg", imageAlt: "Chair at a desk", title: "In the room" },
      { type: "specs" },
      { type: "reviews" },
      { type: "lookbook", images: [{ image: "https://cdn.shopify.com/a.jpg", imageAlt: "Side view" }] },
      { type: "related", limit: 8 },
    ]));
    expect(productInfoModules(layout).map((module) => module.type)).toEqual([
      "summary",
      "options",
      "purchase",
      "dimensions",
      "bulk-quote",
    ]);
    expect(productFullWidthModules(layout).map((module) => module.type)).toEqual([
      "room-scene",
      "specs",
      "reviews",
      "lookbook",
      "related",
    ]);
    expect(() => parseStoreSettings({ product_layout: doc(layout.modules) })).not.toThrow();
  });

  test.each([
    [doc([{ type: "summary" }, { type: "purchase" }]), /gallery is required/],
    [doc([{ type: "gallery" }, { type: "purchase" }]), /summary is required/],
    [doc([{ type: "gallery" }, { type: "summary" }, { type: "purchase" }, { type: "options" }]), /before purchase/],
    [doc([{ type: "gallery" }, { type: "gallery" }, { type: "summary" }, { type: "purchase" }]), /only once/],
    [doc([{ type: "gallery", style: "carousel3d" }, { type: "summary" }, { type: "purchase" }]), /one of/],
    [doc([{ type: "gallery" }, { type: "summary" }, { type: "purchase" }, { type: "reviews", rating: 5 }]), /unknown property/],
    [doc([{ type: "gallery" }, { type: "summary" }, { type: "purchase" }, { type: "bulk-quote", title: "Bulk", actionLabel: "Ask", actionUrl: "https://evil.example" }]), /local path/],
    [doc([{ type: "gallery" }, { type: "summary" }, { type: "purchase" }, { type: "room-scene", image: "https://cdn.shopify.com/a.jpg" }]), /imageAlt is required/],
    [doc([{ type: "gallery" }, { type: "summary" }, { type: "purchase" }, { type: "hotspots" }]), /one of/],
    ["{oops", /valid JSON/],
    [JSON.stringify({ version: 2, modules: [] }), /unsupported version/],
  ])("rejects invalid product layouts %#", (input, message) => {
    expect(() => parseProductLayout(input)).toThrow(message);
    expect(() => parseStoreSettings({ product_layout: input })).toThrow();
  });

  test("review summaries come only from well-formed provider metafields", () => {
    expect(parseReviewSummary('{"scale_min":"1.0","scale_max":"5.0","value":"4.6"}', "23")).toEqual({
      value: 4.6,
      scaleMax: 5,
      count: 23,
    });
    expect(parseReviewSummary(null, "23")).toBeNull();
    expect(parseReviewSummary('{"value":"4.6"}', "0")).toBeNull();
    expect(parseReviewSummary('{"value":"9"}', "3")).toBeNull();
    expect(parseReviewSummary("not json", "3")).toBeNull();
  });
});

describe("collection layout", () => {
  test("blank reproduces the stock collection page", () => {
    expect(parseCollectionLayout("")).toBe(DEFAULT_COLLECTION_LAYOUT);
  });

  test("accepts a display header, story band and colour-blocked grid", () => {
    const layout = parseCollectionLayout(doc([
      { type: "header", style: "display" },
      { type: "story", title: "Built for long days", image: "https://cdn.shopify.com/s.jpg", imageAlt: "Workshop" },
      { type: "products", columns: 4, filters: false, cardTones: ["#FFE08A"] },
    ]));
    expect(layout.modules[2]).toEqual({ type: "products", columns: 4, filters: false, cardTones: ["#ffe08a"] });
  });

  test.each([
    [doc([{ type: "header" }]), /products is required/],
    [doc([{ type: "products" }]), /header is required/],
    [doc([{ type: "header" }, { type: "products", columns: 6 }]), /2 to 4/],
    [doc([{ type: "header" }, { type: "products", filters: "yes" }]), /boolean/],
    [doc([{ type: "header" }, { type: "products" }, { type: "products" }]), /only once/],
    [doc([{ type: "header" }, { type: "products" }, { type: "story", title: "T", actionLabel: "Go" }]), /go together/],
    [doc([{ type: "header" }, { type: "products" }, { type: "story", title: "T", image: "https://cdn.shopify.com/a.jpg" }]), /imageAlt/],
  ])("rejects invalid collection layouts %#", (input, message) => {
    expect(() => parseCollectionLayout(input)).toThrow(message);
  });
});
