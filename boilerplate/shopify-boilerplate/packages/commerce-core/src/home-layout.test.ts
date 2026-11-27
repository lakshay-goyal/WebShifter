import { describe, expect, test } from "bun:test";
import {
  contrastRatio,
  parseHomeLayout,
  readableForeground,
  type HomeLayoutSection,
} from "./home-layout";
import { parseStoreSettings } from "./settings";
import { parseSignatureRegistry, SIGNATURE_REGISTRY } from "./signature-sections";

const registry = parseSignatureRegistry({
  version: 1,
  sections: [
    {
      id: "splash-hero",
      title: "Splash hero",
      description: "Client-specific product splash composition",
      fields: {
        headline: { type: "text", label: "Headline", required: true, max: 60 },
        product: { type: "media", label: "Product cutout", required: true },
        link: { type: "link", label: "Link" },
        field: { type: "color", label: "Colour field" },
      },
    },
  ],
});

const section = (
  value: Partial<HomeLayoutSection> & Pick<HomeLayoutSection, "id" | "type">,
) => ({ enabled: true, items: [], ...value });

function layout(sections: unknown[]): string {
  return JSON.stringify({ version: 1, sections });
}

describe("home layout migration and structured composition", () => {
  test("keeps the legacy ordered CSV contract", () => {
    expect(parseHomeLayout("hero,products,collections")).toEqual({
      version: 1,
      sections: [
        { id: "hero", type: "hero", enabled: true, items: [] },
        { id: "products", type: "products", enabled: true, items: [] },
        { id: "collections", type: "collections", enabled: true, items: [] },
      ],
    });
  });

  test("accepts repeated families with independent content and visibility", () => {
    const input = layout([
      section({
        id: "campaign-hero",
        type: "hero",
        variant: "overlay",
        title: "Original client campaign",
        image: "https://cdn.shopify.com/example.jpg",
        imageAlt: "Product in use",
      }),
      section({ id: "new-products", type: "products", variant: "rail", limit: 8 }),
      section({ id: "best-sellers", type: "products", variant: "grid", limit: 4 }),
      section({
        id: "story-intro",
        type: "story",
        enabled: false,
        items: [{ id: "story-one", title: "Our process", description: "Client copy" }],
      }),
    ]);
    const parsed = parseHomeLayout(input);
    expect(parsed.sections.map((entry) => entry.id)).toEqual([
      "campaign-hero",
      "new-products",
      "best-sellers",
      "story-intro",
    ]);
    expect(parsed.sections[1].variant).toBe("rail");
    expect(parsed.sections[3].enabled).toBe(false);
    expect(() => parseStoreSettings({ sections: input })).not.toThrow();
  });

  test("validates family-specific repeating content", () => {
    const parsed = parseHomeLayout(layout([
      section({
        id: "proof",
        type: "testimonials",
        items: [{ quote: "A supplied statement", author: "Attribution" }],
      }),
      section({
        id: "contact",
        type: "newsletter",
        title: "Updates",
        formAction: "https://provider.example/subscribe",
      }),
    ]));
    expect(parsed.sections[0].items[0].author).toBe("Attribution");
    expect(parsed.sections[1].formAction).toBe("https://provider.example/subscribe");
  });
});

describe("home layout rejects unsafe or ambiguous input", () => {
  test.each([
    layout([section({ id: "one", type: "products" }), section({ id: "one", type: "products" })]),
    layout([section({ id: "one", type: "products", unknown: true })]),
    layout([section({ id: "One Invalid", type: "products" })]),
    layout([section({ id: "one", type: "products", variant: "mosaic" })]),
    layout([section({ id: "one", type: "hero", image: "javascript:alert(1)" })]),
    layout([section({ id: "one", type: "newsletter" })]),
    layout([section({ id: "one", type: "products", formAction: "https://provider.example" })]),
    layout([section({ id: "one", type: "faq", items: [{ question: "Question?" }] })]),
    layout([section({ id: "one", type: "testimonials", items: [{ quote: "Missing attribution" }] })]),
    layout([section({ id: "one", type: "spotlight", actionUrl: "//evil.example" })]),
    JSON.stringify({ version: 2, sections: [section({ id: "one", type: "hero" })] }),
  ])("rejects invalid structured sections", (input) => {
    expect(() => parseHomeLayout(String(input))).toThrow(/Invalid home layout/);
    expect(() => parseStoreSettings({ sections: String(input) })).toThrow();
  });

  test("rejects malformed JSON and invalid legacy duplicates", () => {
    expect(() => parseHomeLayout("{not json")).toThrow(/valid JSON/);
    expect(() => parseHomeLayout("hero,hero")).toThrow(/unique/);
    expect(() => parseHomeLayout("hero,campaign")).toThrow(/legacy/);
  });

  test("bounds sections and repeating items", () => {
    expect(() => parseHomeLayout(layout(
      Array.from({ length: 25 }, (_, index) => section({ id: `s-${index}`, type: "products" })),
    ))).toThrow(/24/);
    expect(() => parseHomeLayout(layout([
      section({
        id: "features",
        type: "features",
        items: Array.from({ length: 25 }, (_, index) => ({ title: `Feature ${index}` })),
      }),
    ]))).toThrow(/24/);
  });
});

describe("art direction: backgrounds, dividers, decorations", () => {
  test("accepts colour blocks, shaped edges, stickers and a layered hero", () => {
    const parsed = parseHomeLayout(layout([
      section({
        id: "range",
        type: "products",
        cardTones: ["#FFD966", "#cdeac0"],
        background: { kind: "color-block", color: "#f4c430", foreground: "#111111" },
        divider: { top: "wave", bottom: "drip" },
        decorations: [
          { kind: "sticker", text: "Limited edition", position: "top-start", rotate: -12, size: "md", tone: "accent" },
          { kind: "motif", motif: "burst", position: "bottom-end" },
        ],
      }),
      section({
        id: "hero",
        type: "hero",
        variant: "layered",
        image: "https://cdn.shopify.com/can.png",
        imageAlt: "Sparkling water can",
        backdropText: "Zest",
        background: { kind: "gradient", from: "#4caf50", to: "#2e7d32", angle: 135 },
      }),
    ]));
    expect(parsed.sections[0].cardTones).toEqual(["#ffd966", "#cdeac0"]);
    expect(parsed.sections[0].divider).toEqual({ top: "wave", bottom: "drip" });
    expect(parsed.sections[0].decorations?.[0]).toEqual({
      kind: "sticker",
      text: "Limited edition",
      position: "top-start",
      rotate: -12,
      size: "md",
      tone: "accent",
    });
    expect(parsed.sections[1].backdropText).toBe("Zest");
  });

  test.each([
    [{ background: { kind: "color-block", color: "#ffff00", foreground: "#ffffff" } }, /contrast/],
    [{ background: { kind: "color-block", color: "red" } }, /#rrggbb/],
    [{ background: { kind: "image", image: "http://insecure.example/a.jpg" } }, /HTTPS/],
    [{ background: { kind: "image", image: "https://cdn.shopify.com/a.jpg", overlay: 5 } }, /45 to 85/],
    [{ background: { kind: "image", image: "https://cdn.shopify.com/a.jpg", overlay: 20 } }, /45 to 85/],
    [{ background: { kind: "image", image: "https://cdn.shopify.com/a.jpg", foreground: "#111111" } }, /scrim/],
    [{ cardTones: ["#777777"] }, /4\.5:1/],
    [{ cardTones: ["#ffd966", "#787878"] }, /cardTones\[1\]/],
    [{ background: { kind: "tone", tone: "neon" } }, /one of/],
    [{ background: { kind: "gradient", from: "#000000", to: "#ffffff", extra: 1 } }, /unknown property/],
    [{ divider: { top: "spikes" } }, /one of/],
    [{ divider: { left: "wave" } }, /unknown property/],
    [{ decorations: [{ kind: "sticker", position: "top-start" }] }, /require text/],
    [{ decorations: [{ kind: "badge", text: "4.9 stars", position: "top-end" }] }, /ratings/],
    [{ decorations: [{ kind: "badge", text: "1,200 reviews", position: "top-end" }] }, /ratings/],
    [{ decorations: [{ kind: "sticker", text: "Sale ends tonight", position: "top-end" }] }, /urgency/],
    [{ decorations: [{ kind: "sticker", text: "New", position: "top-end", rotate: 90 }] }, /-45 to 45/],
    [{ decorations: [{ kind: "motif", motif: "burst", image: "https://cdn.shopify.com/x.png", position: "top-end" }] }, /imageAlt/],
    [{ decorations: Array.from({ length: 7 }, () => ({ kind: "motif", motif: "star", position: "top-end" })) }, /6/],
    [{ type: "faq", cardTones: ["#ffffff"] }, /only supported for products/],
    [{ type: "hero", backdropText: "Zest" }, /layered hero/],
    [{ type: "hero", variant: "layered" }, /product cutout/],
    [{ tone: "muted", background: { kind: "tone", tone: "brand" } }, /both tone/],
  ])("rejects invalid art direction %#", (overrides, message) => {
    const input = layout([section({ id: "one", type: "products", ...(overrides as object) } as never)]);
    expect(() => parseHomeLayout(input)).toThrow(message as RegExp);
  });
});

describe("signature sections", () => {
  test("the shipped registry is empty, so signature sections are rejected by default", () => {
    expect(SIGNATURE_REGISTRY.sections).toEqual([]);
    expect(() => parseHomeLayout(layout([
      section({ id: "sig", type: "signature", signature: "splash-hero" } as never),
    ]))).toThrow(/not registered/);
  });

  test("validates fields against the client registry entry", () => {
    const parsed = parseHomeLayout(layout([
      section({
        id: "sig",
        type: "signature",
        signature: "splash-hero",
        fields: { headline: "Zest Citrus", product: "https://cdn.shopify.com/can.png", field: "#4CAF50" },
      } as never),
    ]), registry);
    expect(parsed.sections[0].fields).toEqual({
      headline: "Zest Citrus",
      product: "https://cdn.shopify.com/can.png",
      field: "#4caf50",
    });
  });

  test.each([
    [{ signature: "splash-hero", fields: { product: "https://cdn.shopify.com/can.png" } }, /headline is required/],
    [{ signature: "splash-hero", fields: { headline: "x", product: "javascript:alert(1)" } }, /HTTPS/],
    [{ signature: "splash-hero", fields: { headline: "x", product: "https://cdn.shopify.com/a.png", link: "//evil" } }, /local path/],
    [{ signature: "splash-hero", fields: { headline: "x".repeat(61), product: "https://cdn.shopify.com/a.png" } }, /1–60/],
    [{ signature: "splash-hero", fields: { headline: "x", product: "https://cdn.shopify.com/a.png", other: "y" } }, /unknown property/],
    [{}, /signature is required/],
  ])("rejects invalid signature content %#", (overrides, message) => {
    const input = layout([section({ id: "sig", type: "signature", ...(overrides as object) } as never)]);
    expect(() => parseHomeLayout(input, registry)).toThrow(message as RegExp);
  });

  test("signature props are rejected on other section types and registries are strict", () => {
    expect(() => parseHomeLayout(layout([
      section({ id: "p", type: "products", signature: "splash-hero" } as never),
    ]), registry)).toThrow(/only supported for signature/);
    expect(() => parseSignatureRegistry({
      version: 1,
      sections: [{ id: "a", title: "A", description: "", fields: { x: { type: "script", label: "X" } } }],
    })).toThrow(/not supported/);
    expect(() => parseSignatureRegistry({
      version: 1,
      sections: [
        { id: "a", title: "A", description: "", fields: {} },
        { id: "a", title: "B", description: "", fields: {} },
      ],
    })).toThrow(/duplicated/);
  });
});

test("contrast helpers follow WCAG relative luminance", () => {
  expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 0);
  expect(readableForeground("#ffd966")).toBe("#111111");
  expect(readableForeground("#1b5e20")).toBe("#ffffff");
});
