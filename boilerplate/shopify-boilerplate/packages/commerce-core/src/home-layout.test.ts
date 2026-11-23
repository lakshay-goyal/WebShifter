import { describe, expect, test } from "bun:test";
import { parseHomeLayout, type HomeLayoutSection } from "./home-layout";
import { parseStoreSettings } from "./settings";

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
