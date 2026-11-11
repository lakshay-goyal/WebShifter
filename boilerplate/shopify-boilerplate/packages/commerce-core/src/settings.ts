import { SHOPIFY_COUNTRIES, SHOPIFY_LANGUAGES } from "./market-codes";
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
  accent: "#126747",
  on_accent: "#ffffff",
  canvas: "#f8f7f3",
  font: "sans-serif",
  density: "comfortable",
  free_shipping_threshold: "",
  country: "US",
  language: "EN",
};
export type StoreSettings = { [K in keyof typeof SETTINGS_DEFAULTS]: string };
export const SETTINGS_FIELDS = Object.keys(
  SETTINGS_DEFAULTS,
) as (keyof StoreSettings)[];
export const SETTINGS_CHOICES: Partial<
  Record<keyof StoreSettings, readonly string[]>
> = {
  hero_variant: ["overlay", "split", "minimal"],
  collection_columns: ["2", "3", "4"],
  font: ["sans-serif", "serif", "monospace"],
  density: ["compact", "comfortable"],
  country: SHOPIFY_COUNTRIES,
  language: SHOPIFY_LANGUAGES,
};
export function parseStoreSettings(
  input: Record<string, unknown>,
): StoreSettings {
  for (const key of Object.keys(input))
    if (!SETTINGS_FIELDS.includes(key as keyof StoreSettings))
      throw new Error(`Unknown setting: ${key}`);
  const result = { ...SETTINGS_DEFAULTS };
  for (const key of SETTINGS_FIELDS) {
    const value = input[key] ?? result[key];
    if (
      typeof value !== "string" ||
      value.length > (key === "hero_description" ? 4000 : 500)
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
  const sections = result.sections.split(",");
  if (
    !sections.length ||
    new Set(sections).size !== sections.length ||
    sections.some(
      (section) => !["hero", "products", "collections"].includes(section),
    )
  )
    throw new Error(
      "Sections must be a unique ordered list of hero, products, collections",
    );
  return result;
}
export function settingsCss(settings: StoreSettings): Record<string, string> {
  return {
    "--color-primary": settings.accent,
    "--color-interactive": settings.accent,
    "--color-interactive-text": settings.on_accent,
    "--color-canvas": settings.canvas,
    "--font-body": settings.font,
    "--font-heading": settings.font,
    "--spacing-margin": settings.density === "compact" ? "1rem" : "2rem",
  };
}
