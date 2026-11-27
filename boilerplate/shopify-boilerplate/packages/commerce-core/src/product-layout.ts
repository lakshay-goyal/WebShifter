/**
 * Merchant-owned product page composition (`product_layout` setting).
 *
 * An empty value is the default layout, which reproduces the stock PDP:
 * grid gallery, then vendor/title/price, excerpt, swatches, purchase form and
 * the description accordion in the sticky column, then related products.
 *
 * Modules are an ordered list. `gallery` fills the media column; info modules
 * render in order in the sticky column; full-width modules render below the
 * fold in order. Data modules (`dimensions`, `specs`, `reviews`) only render
 * when the product supplies real data (Storefront-visible metafields:
 * custom.dimensions, custom.specifications, reviews.rating and
 * reviews.rating_count); they never invent copy, ratings or counts.
 */
import {
  layoutChoice,
  layoutFail,
  layoutImages,
  layoutInteger,
  layoutLocalPath,
  layoutMedia,
  layoutObject,
  layoutText,
  parseLayoutDocument,
  type LayoutImage,
} from "./layout-fields";

export const PRODUCT_MODULE_TYPES = [
  "gallery",
  "summary",
  "excerpt",
  "options",
  "purchase",
  "details",
  "dimensions",
  "bulk-quote",
  "specs",
  "room-scene",
  "lookbook",
  "reviews",
  "related",
] as const;
export type ProductModuleType = (typeof PRODUCT_MODULE_TYPES)[number];

export const PRODUCT_INFO_MODULES: readonly ProductModuleType[] = [
  "summary",
  "excerpt",
  "options",
  "purchase",
  "details",
  "dimensions",
  "bulk-quote",
];
export const PRODUCT_GALLERY_STYLES = ["grid", "stack", "single"] as const;
export const PRODUCT_SWATCH_STYLES = ["auto", "pill"] as const;

export type ProductModule =
  | { type: "gallery"; style: (typeof PRODUCT_GALLERY_STYLES)[number] }
  | { type: "summary" | "excerpt" | "purchase" | "details" | "dimensions" | "specs"; title?: string }
  | { type: "options"; swatches: (typeof PRODUCT_SWATCH_STYLES)[number] }
  | { type: "bulk-quote"; title: string; description?: string; actionLabel: string; actionUrl: string }
  | { type: "room-scene"; image: string; imageAlt: string; title?: string; description?: string }
  | { type: "lookbook"; title?: string; images: LayoutImage[] }
  | { type: "reviews"; title?: string }
  | { type: "related"; title?: string; limit: number };

export interface ProductLayout {
  version: 1;
  modules: ProductModule[];
}

export const DEFAULT_PRODUCT_LAYOUT: ProductLayout = {
  version: 1,
  modules: [
    { type: "gallery", style: "grid" },
    { type: "summary" },
    { type: "excerpt" },
    { type: "options", swatches: "auto" },
    { type: "purchase" },
    { type: "details" },
    { type: "related", title: "More products", limit: 4 },
  ],
};

const SCOPE = "product";
const fail = (message: string): never => layoutFail(SCOPE, message);

function parseModule(value: unknown, index: number): ProductModule {
  const path = `modules[${index}]`;
  const peek = layoutObject(SCOPE, value, path, [
    "type",
    "style",
    "swatches",
    "title",
    "description",
    "actionLabel",
    "actionUrl",
    "image",
    "imageAlt",
    "images",
    "limit",
  ]);
  const type = layoutChoice(SCOPE, peek.type, PRODUCT_MODULE_TYPES, `${path}.type`) ?? fail(`${path}.type is required`);
  const only = (keys: string[]) => layoutObject(SCOPE, value, path, ["type", ...keys]);
  const title = (input: Record<string, unknown>) => layoutText(SCOPE, input.title, `${path}.title`, 120);
  switch (type) {
    case "gallery": {
      const input = only(["style"]);
      return { type, style: layoutChoice(SCOPE, input.style, PRODUCT_GALLERY_STYLES, `${path}.style`) ?? "grid" };
    }
    case "options": {
      const input = only(["swatches"]);
      return { type, swatches: layoutChoice(SCOPE, input.swatches, PRODUCT_SWATCH_STYLES, `${path}.swatches`) ?? "auto" };
    }
    case "bulk-quote": {
      const input = only(["title", "description", "actionLabel", "actionUrl"]);
      return {
        type,
        title: title(input) ?? fail(`${path}.title is required`),
        description: layoutText(SCOPE, input.description, `${path}.description`, 600),
        actionLabel: layoutText(SCOPE, input.actionLabel, `${path}.actionLabel`, 80) ?? fail(`${path}.actionLabel is required`),
        // A real enquiry destination (contact page or form route), never a dead button.
        actionUrl: layoutLocalPath(SCOPE, input.actionUrl, `${path}.actionUrl`) ?? fail(`${path}.actionUrl is required`),
      };
    }
    case "room-scene": {
      const input = only(["image", "imageAlt", "title", "description"]);
      return {
        type,
        image: layoutMedia(SCOPE, input.image, `${path}.image`) ?? fail(`${path}.image is required`),
        imageAlt: layoutText(SCOPE, input.imageAlt, `${path}.imageAlt`, 300) ?? fail(`${path}.imageAlt is required`),
        title: title(input),
        description: layoutText(SCOPE, input.description, `${path}.description`, 600),
      };
    }
    case "lookbook": {
      const input = only(["title", "images"]);
      return { type, title: title(input), images: layoutImages(SCOPE, input.images, `${path}.images`) };
    }
    case "related": {
      const input = only(["title", "limit"]);
      return { type, title: title(input), limit: layoutInteger(SCOPE, input.limit, `${path}.limit`, 1, 8) ?? 4 };
    }
    default: {
      const input = only(["title"]);
      return { type, title: title(input) };
    }
  }
}

export function parseProductLayout(value: string): ProductLayout {
  const root = parseLayoutDocument(SCOPE, value);
  if (!root) return DEFAULT_PRODUCT_LAYOUT;
  const modules = (root.modules as unknown[]).map(parseModule);
  const types = modules.map((module) => module.type);
  const repeatable = new Set<ProductModuleType>(["room-scene", "lookbook"]);
  for (const type of types) {
    if (!repeatable.has(type) && types.indexOf(type) !== types.lastIndexOf(type)) {
      fail(`${type} may appear only once`);
    }
  }
  for (const required of ["gallery", "summary", "purchase"] as const) {
    if (!types.includes(required)) fail(`${required} is required on every product page`);
  }
  if (types.includes("options") && types.indexOf("options") > types.indexOf("purchase")) {
    fail("options must come before purchase so variants are chosen before adding to cart");
  }
  return { version: 1, modules };
}

export function productInfoModules(layout: ProductLayout): ProductModule[] {
  return layout.modules.filter((module) => PRODUCT_INFO_MODULES.includes(module.type));
}

/**
 * Info modules with variant selection guaranteed. A layout may leave `options`
 * out (it is optional for single-variant catalogues), but a product with a
 * real choice must never render `purchase` without a way to choose: in that
 * case an `options` module (auto swatches) is placed directly before
 * `purchase`, where the PDP groups both into one form. Done at render time so
 * layouts saved before this rule still sell multi-variant products.
 */
export function withVariantOptions(modules: ProductModule[], hasVariantChoice: boolean): ProductModule[] {
  if (!hasVariantChoice || modules.some((module) => module.type === "options")) return modules;
  const purchase = modules.findIndex((module) => module.type === "purchase");
  if (purchase < 0) return modules;
  return [...modules.slice(0, purchase), { type: "options", swatches: "auto" }, ...modules.slice(purchase)];
}

export function productFullWidthModules(layout: ProductLayout): ProductModule[] {
  return layout.modules.filter(
    (module) => module.type !== "gallery" && !PRODUCT_INFO_MODULES.includes(module.type),
  );
}

/**
 * Shopify's standard product-reviews metafields, parsed defensively. Returns
 * null for absent or malformed data so reviews are hidden rather than invented.
 */
export function parseReviewSummary(
  rating: string | null | undefined,
  count: string | null | undefined,
): { value: number; scaleMax: number; count: number } | null {
  if (!rating || !count) return null;
  try {
    const parsed = JSON.parse(rating) as { value?: unknown; scale_max?: unknown };
    const value = Number(parsed.value);
    const scaleMax = Number(parsed.scale_max ?? 5);
    const total = Number(count);
    if (!Number.isFinite(value) || !Number.isFinite(scaleMax) || scaleMax <= 0) return null;
    if (!Number.isInteger(total) || total < 1 || value < 0 || value > scaleMax) return null;
    return { value, scaleMax, count: total };
  } catch {
    return null;
  }
}
