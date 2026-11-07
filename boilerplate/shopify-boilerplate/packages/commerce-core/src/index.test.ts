import { describe, expect, test } from "bun:test";

import {
  addDiscountCode,
  addMoney,
  buildBreadcrumbJsonLd,
  buildCartPermalink,
  buildCheckoutUrl,
  buildLoginHref,
  buildProductJsonLd,
  cartSubtotal,
  compareMoney,
  countFilterParams,
  describeSuggestionCount,
  findVariantByOptions,
  formatMoney,
  getAvailabilityState,
  getFreeShippingProgress,
  getOptionValueStates,
  isSafeRedirectPath,
  isValidEmail,
  normalizeDiscountCode,
  pageRangeLabel,
  parseSortToken,
  rankRelatedProducts,
  rankSuggestions,
  readFilterParamGroups,
  salePercent,
  safeRedirectPath,
  setCartLineQuantity,
  sumMoney,
  toSortToken,
  upsertCartLine,
  validateCart,
  validateForm,
} from "./index";

const usd = (amount: string) => ({ amount, currencyCode: "USD" });

describe("money", () => {
  test("formats and compares by currency", () => {
    expect(formatMoney(usd("19.9"), { locale: "en-US" })).toBe("$19.90");
    expect(compareMoney(usd("10"), usd("12"))).toBe(-2);
    expect(() => compareMoney(usd("10"), { amount: "10", currencyCode: "EUR" })).toThrow();
  });

  test("sums with the first currency and rejects mixing", () => {
    expect(sumMoney([usd("10"), usd("2.25")]).amount).toBe("12.25");
    expect(() => addMoney(usd("1"), { amount: "1", currencyCode: "EUR" })).toThrow();
  });

  test("detects markdowns without inventing discounts", () => {
    expect(salePercent(usd("80"), usd("100"))).toBe(20);
    expect(salePercent(usd("100"), usd("100"))).toBeNull();
    expect(salePercent(usd("120"), usd("100"))).toBeNull();
  });
});

describe("variants", () => {
  const product = {
    handle: "tee",
    options: [
      {
        name: "Color",
        values: [{ name: "Black" }, { name: "White" }],
      },
      {
        name: "Size",
        values: [{ name: "S" }, { name: "M" }],
      },
    ],
    variants: [
      {
        id: "black-s",
        availableForSale: false,
        quantityAvailable: 0,
        selectedOptions: [
          { name: "Color", value: "Black" },
          { name: "Size", value: "S" },
        ],
      },
      {
        id: "black-m",
        availableForSale: true,
        quantityAvailable: 3,
        selectedOptions: [
          { name: "Color", value: "Black" },
          { name: "Size", value: "M" },
        ],
      },
      {
        id: "white-m",
        availableForSale: true,
        quantityAvailable: 40,
        selectedOptions: [
          { name: "Color", value: "White" },
          { name: "Size", value: "M" },
        ],
      },
    ],
  };

  test("matches variants case-insensitively", () => {
    expect(
      findVariantByOptions(product.variants, [
        { name: "color", value: "black" },
        { name: "SIZE", value: "m" },
      ])?.id,
    ).toBe("black-m");
  });

  test("computes option availability from the catalog", () => {
    const states = getOptionValueStates(product, "Color", [
      { name: "Color", value: "Black" },
      { name: "Size", value: "M" },
    ]);
    expect(states.find((state) => state.value === "Black")?.available).toBe(true);
    expect(states.find((state) => state.value === "White")?.available).toBe(true);

    const withSmall = getOptionValueStates(product, "Color", [
      { name: "Color", value: "Black" },
      { name: "Size", value: "S" },
    ]);
    expect(withSmall.find((state) => state.value === "White")?.available).toBe(false);
  });

  test("labels stock states from a configurable threshold", () => {
    expect(getAvailabilityState({ availableForSale: true, quantityAvailable: 3 })).toBe(
      "low-stock",
    );
    expect(
      getAvailabilityState(
        { availableForSale: true, quantityAvailable: 3 },
        { lowStockThreshold: 2 },
      ),
    ).toBe("in-stock");
    expect(getAvailabilityState({ availableForSale: false })).toBe("out-of-stock");
  });
});

describe("cart", () => {
  const line = (id: string, quantity: number, price = "10") => ({
    id,
    quantity,
    merchandise: { id: `gid://variant/${id}`, availableForSale: true, price: usd(price) },
  });

  test("upserts equivalent lines and clamps quantity", () => {
    const first = upsertCartLine([], {
      merchandise: { id: "gid://variant/a", availableForSale: true, price: usd("10") },
      quantity: 1,
    });
    const second = upsertCartLine(first, {
      merchandise: { id: "gid://variant/a", availableForSale: true, price: usd("10") },
      quantity: 200,
    });
    expect(second).toHaveLength(1);
    expect(second[0]?.quantity).toBe(99);
  });

  test("removes a line at quantity zero", () => {
    expect(setCartLineQuantity([line("a", 2)], "a", 0)).toHaveLength(0);
  });

  test("derives subtotal from line costs or unit prices", () => {
    expect(cartSubtotal({ lines: [line("a", 2), line("b", 3, "4.50")] })).toEqual({
      amount: "33.5",
      currencyCode: "USD",
    });
  });

  test("validates owned states and caps", () => {
    const issues = validateCart({ lines: [line("a", 100)] });
    expect(issues.map((issue) => issue.code)).toContain("quantity-limit");
  });

  test("free shipping progress is threshold-driven", () => {
    const progress = getFreeShippingProgress(usd("40"), usd("100"));
    expect(progress.qualified).toBe(false);
    expect(progress.remaining).toEqual({ amount: "60", currencyCode: "USD" });
    expect(progress.percentage).toBe(40);
  });

  test("deduplicates discount codes", () => {
    expect(normalizeDiscountCode(" save10 ")).toBe("SAVE10");
    expect(addDiscountCode(["SAVE10"], "save10")).toEqual(["SAVE10"]);
  });
});

describe("filters", () => {
  test("round-trips sort tokens", () => {
    const parsed = parseSortToken("price-desc", ["price", "title"]);
    expect(parsed).toEqual({ key: "price", direction: "desc" });
    expect(toSortToken(parsed!)).toBe("price-desc");
  });

  test("falls back to a configured default", () => {
    expect(parseSortToken("unknown", ["price"], { defaultKey: "price" })).toEqual({
      key: "price",
      direction: "asc",
    });
  });

  test("groups filter params without counting sort or pagination", () => {
    const params = new URLSearchParams(
      "filter.v.tag=Sale&filter.v.tag=New&sort_by=price-asc&after=abc",
    );
    expect(readFilterParamGroups(params)).toEqual([
      { name: "filter.v.tag", values: ["Sale", "New"] },
    ]);
    expect(countFilterParams(params)).toBe(2);
  });
});

describe("checkout", () => {
  test("appends discount, locale and attributes without losing the base", () => {
    const url = buildCheckoutUrl("https://shop.example/checkout/abc?key=1", {
      discountCodes: ["SAVE10"],
      locale: "fr",
      attributes: [{ key: "gift", value: "yes" }],
    });
    expect(url).toContain("discount=SAVE10");
    expect(url).toContain("locale=fr");
    expect(url).toContain("attributes%5Bgift%5D=yes");
    expect(url).toContain("key=1");
  });

  test("builds no-JS cart permalinks from GIDs", () => {
    expect(
      buildCartPermalink({
        storeDomain: "shop.example",
        items: [{ variantId: "gid://shopify/ProductVariant/123", quantity: 2 }],
      }),
    ).toBe("https://shop.example/cart/123:2");
    expect(
      buildCartPermalink({
        storeDomain: "shop.example",
        items: [{ variantId: "gid://shopify/ProductVariant/123", quantity: 2 }],
        path: false,
      }),
    ).toBe("https://shop.example/123:2");
  });

  test("rejects non-http checkout URLs", () => {
    expect(buildCheckoutUrl("javascript:alert(1)")).toBeNull();
  });
});

describe("auth", () => {
  test("blocks open redirects", () => {
    expect(isSafeRedirectPath("/account")).toBe(true);
    expect(isSafeRedirectPath("//evil.example")).toBe(false);
    expect(isSafeRedirectPath("/\\evil.example")).toBe(false);
    expect(isSafeRedirectPath("https://evil.example")).toBe(false);
    expect(safeRedirectPath("//evil.example", { defaultPath: "/" })).toBe("/");
  });

  test("builds a login link with a safe return target", () => {
    expect(buildLoginHref("/account/login", "/cart")).toBe(
      "/account/login?return_to=%2Fcart",
    );
    expect(buildLoginHref("/account/login", "//evil.example")).toBe(
      "/account/login?return_to=%2F",
    );
  });
});

describe("search, seo and validation", () => {
  test("ranks prefix matches above contains and keywords", () => {
    const ranked = rankSuggestions(
      [
        { title: "Running shoe", popularity: 10 },
        { title: "Trail runner", keywords: ["running"] },
        { title: "Hat" },
      ],
      "running",
    );
    expect(ranked.map((item) => item.title)).toEqual([
      "Running shoe",
      "Trail runner",
    ]);
  });

  test("describes suggestion counts honestly", () => {
    expect(describeSuggestionCount("tee", 1)).toBe("1 suggestion for “tee”");
    expect(describeSuggestionCount("tee", 0)).toBe("No suggestions for “tee”");
  });

  test("builds product and breadcrumb JSON-LD", () => {
    const product = buildProductJsonLd({
      name: "Tee",
      url: "https://shop.example/products/tee",
      offers: [{ price: "20.00", currencyCode: "USD", url: "https://shop.example/products/tee" }],
    });
    expect(product["@type"]).toBe("Product");
    expect((product.offers as Array<Record<string, unknown>>)[0]?.priceCurrency).toBe("USD");

    const breadcrumbs = buildBreadcrumbJsonLd(
      [{ name: "Home", url: "/" }, { name: "Tee", url: "/products/tee" }],
      "https://shop.example",
    );
    expect(breadcrumbs["@type"]).toBe("BreadcrumbList");
  });

  test("validates emails and composed form fields", () => {
    expect(isValidEmail("buyer@example.com")).toBe(true);
    expect(isValidEmail("buyer@")).toBe(false);
    expect(
      validateForm({ email: "" }, { email: [(value) => (value ? null : "Required")] }),
    ).toEqual({ email: ["Required"] });
  });
});

describe("pagination", () => {
  test("labels ranges and handles undefined totals", () => {
    expect(pageRangeLabel(1, 24, 100, { itemNoun: "products" })).toBe(
      "Showing 1–24 of 100 products",
    );
    expect(pageRangeLabel(2, 24, undefined, { itemNoun: "products" })).toBe(
      "Showing 25–48 products",
    );
  });
});

describe("recommendations", () => {
  const source = {
    handle: "source",
    productType: "Shoes",
    vendor: "Acme",
    tags: ["running", "sale"],
    priceRange: { minVariantPrice: usd("100") },
    availableForSale: true,
  };

  test("ranks on configurable signals and excludes the source", () => {
    const ranked = rankRelatedProducts(source, [
      { handle: "source", productType: "Shoes" },
      {
        handle: "close",
        productType: "Shoes",
        vendor: "Acme",
        tags: ["running"],
        priceRange: { minVariantPrice: usd("110") },
        availableForSale: true,
      },
      { handle: "far", productType: "Hats", priceRange: { minVariantPrice: usd("400") } },
    ]);
    expect(ranked[0]?.product.handle).toBe("close");
    expect(ranked.some((entry) => entry.product.handle === "source")).toBe(false);
  });
});
