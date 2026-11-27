import { SHOPIFY_COUNTRIES, SHOPIFY_LANGUAGES } from "./market-codes";
import { parseCollectionLayout } from "./collection-layout";
import { parseHomeLayout } from "./home-layout";
import { parseProductLayout } from "./product-layout";
import {
  DEFAULT_FONT_BODY,
  DEFAULT_FONT_DISPLAY,
  LEGACY_FONT_MAP,
  fontIdsFor,
  fontStack,
} from "./fonts";
/** Public, merchant-owned projection. Never store credentials or private data here. */
export const SETTINGS_TYPE = "agency_storefront_settings";
export const SETTINGS_HANDLE = "published";
export const SETTINGS_DEFAULTS = {
  hero_title: "",
  hero_description: "",
  hero_image: "",
  hero_image_alt: "",
  hero_link: "/collections",
  hero_button: "Shop now",
  announcement: "",
  logo_url: "",
  logo_alt: "",
  brand_description: "",
  main_menu: "main-menu",
  footer_menu: "footer",
  footer_heading: "Customer care",
  hero_variant: "overlay",
  collection_columns: "3",
  products_heading: "New arrivals",
  collections_heading: "Shop by category",
  sections: "hero,products,collections",
  product_layout: "",
  collection_layout: "",
  accent: "#126747",
  on_accent: "#ffffff",
  canvas: "#f8f7f3",
  font_display: DEFAULT_FONT_DISPLAY,
  font_body: DEFAULT_FONT_BODY,
  density: "comfortable",
  free_shipping_threshold: "",
  country: "US",
  language: "EN",
};
/** JSON layout documents; everything else is a short single-line value. */
export const LAYOUT_FIELDS = new Set<string>(["sections", "product_layout", "collection_layout"]);
export type StoreSettings = { [K in keyof typeof SETTINGS_DEFAULTS]: string };
export const SETTINGS_FIELDS = Object.keys(
  SETTINGS_DEFAULTS,
) as (keyof StoreSettings)[];
export const SETTINGS_CHOICES: Partial<
  Record<keyof StoreSettings, readonly string[]>
> = {
  hero_variant: ["overlay", "split", "centered", "minimal", "compact"],
  collection_columns: ["2", "3", "4"],
  font_display: fontIdsFor("display"),
  font_body: fontIdsFor("body"),
  density: ["compact", "comfortable"],
  country: SHOPIFY_COUNTRIES,
  language: SHOPIFY_LANGUAGES,
};
/**
 * The retired single `font` field (sans-serif | serif | monospace) is still
 * accepted from metaobjects saved before font_display/font_body existed. It
 * only fills fonts the input does not set explicitly and is never re-emitted.
 */
function migrateLegacyFont(
  input: Record<string, unknown>,
): Record<string, unknown> {
  if (!("font" in input)) return input;
  const { font, ...rest } = input;
  const legacy = typeof font === "string" ? font.trim() : font;
  if (legacy === "" || legacy === undefined || legacy === null) return rest;
  const mapped = typeof legacy === "string" ? LEGACY_FONT_MAP[legacy] : undefined;
  if (!mapped) throw new Error("Invalid font");
  return {
    ...rest,
    font_display: rest.font_display || mapped,
    font_body: rest.font_body || mapped,
  };
}
export function parseStoreSettings(
  raw: Record<string, unknown>,
): StoreSettings {
  const input = migrateLegacyFont(raw);
  for (const key of Object.keys(input))
    if (!SETTINGS_FIELDS.includes(key as keyof StoreSettings))
      throw new Error(`Unknown setting: ${key}`);
  const result = { ...SETTINGS_DEFAULTS };
  for (const key of SETTINGS_FIELDS) {
    const value = input[key] ?? result[key];
    if (
      typeof value !== "string" ||
      value.length > (key === "hero_description" ? 4000 : LAYOUT_FIELDS.has(key) ? 50000 : 500)
    )
      throw new Error(`Invalid ${key}`);
    result[key] = value.trim();
    if (SETTINGS_CHOICES[key] && !SETTINGS_CHOICES[key]?.includes(result[key]))
      throw new Error(`Invalid ${key}`);
  }
  for (const key of ["accent", "on_accent", "canvas"] as const)
    if (!/^#[0-9a-f]{6}$/i.test(result[key])) throw new Error(`Invalid ${key}`);
  if (
    result.logo_url &&
    (!URL.canParse(result.logo_url) ||
      new URL(result.logo_url).protocol !== "https:")
  )
    throw new Error("Logo must be an HTTPS media URL");
  for (const key of ["main_menu", "footer_menu"] as const)
    if (!/^[a-z0-9-]{1,80}$/.test(result[key]))
      throw new Error("Invalid menu handle");
  if (
    result.hero_image &&
    (!URL.canParse(result.hero_image) ||
      new URL(result.hero_image).protocol !== "https:")
  )
    throw new Error("Hero image must be an HTTPS media URL");
  if (!/^\/(?!\/)[^\\\s]*$/.test(result.hero_link))
    throw new Error("Hero link must be a local path");
  if (
    result.free_shipping_threshold &&
    !/^\d{1,9}(\.\d{1,2})?$/.test(result.free_shipping_threshold)
  )
    throw new Error("Invalid free shipping threshold");
  parseHomeLayout(result.sections);
  parseProductLayout(result.product_layout);
  parseCollectionLayout(result.collection_layout);
  return result;
}
export function settingsCss(settings: StoreSettings): Record<string, string> {
  return {
    "--color-primary": settings.accent,
    "--color-interactive": settings.accent,
    "--color-interactive-text": settings.on_accent,
    "--color-canvas": settings.canvas,
    ...fontCss(settings),
    "--spacing-margin": settings.density === "compact" ? "1rem" : "2rem",
  };
}
/**
 * Font overrides only when they differ from the token defaults, so a default
 * store keeps the core Inter-first stack. The heading is emitted ONLY when a
 * display font was chosen: these declarations are inline on <html>, so they
 * beat a client's signature heading face in client-theme.css/signature.css.
 * With only a new body font, --font-heading stays with the theme (the client
 * face, or the token chain's var(--font-body)).
 */
function fontCss(settings: StoreSettings): Record<string, string> {
  const css: Record<string, string> = {};
  if (settings.font_body !== DEFAULT_FONT_BODY) css["--font-body"] = fontStack(settings.font_body);
  if (settings.font_display !== DEFAULT_FONT_DISPLAY)
    css["--font-heading"] = fontStack(settings.font_display);
  return css;
}
/** Registry IDs the page must load (display first: it is usually the LCP text). */
export function settingsFontIds(settings: StoreSettings): string[] {
  return [...new Set([settings.font_display, settings.font_body])];
}
