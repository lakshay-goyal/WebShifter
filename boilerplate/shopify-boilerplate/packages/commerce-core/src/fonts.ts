/**
 * Registry of self-hosted storefront fonts.
 *
 * Every entry is SIL Open Font License 1.1 (or a system stack with no file),
 * ships as a latin-subset woff2 under `apps/storefront/public/fonts/<id>/`
 * together with its LICENSE, and is declared with `font-display: swap`.
 * Merchant settings may only reference IDs from this list, so a setting can
 * never inject an arbitrary family, URL or CSS. Add a client font by following
 * `apps/storefront/public/fonts/README.md`; the same IDs exist in the
 * WordPress block theme (`assets/fonts/`).
 */

export type FontRole = "display" | "body";
export type FontCategory = "sans" | "serif" | "display" | "mono";

export interface FontDefinition {
  id: string;
  /** CSS family name used in `@font-face` and stacks. */
  family: string;
  category: FontCategory;
  /** Roles the font is suitable for. Display-only faces cannot be body text. */
  roles: readonly FontRole[];
  /** Fallback stack appended after the family; always ends with a generic. */
  fallback: string;
  /** Public path of the woff2 file; absent for system stacks. */
  file?: string;
  /** `font-weight` descriptor: a single weight or a variable range. */
  weight?: string;
  license: "OFL-1.1" | "system";
}

const SANS_FALLBACK =
  '"SF Pro Text", -apple-system, "BlinkMacSystemFont", "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const SERIF_FALLBACK = 'Georgia, "Times New Roman", serif';
const MONO_FALLBACK = 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace';

export const FONT_REGISTRY: readonly FontDefinition[] = [
  { id: "inter", family: "Inter", category: "sans", roles: ["display", "body"], fallback: SANS_FALLBACK, file: "/fonts/inter/inter-variable.woff2", weight: "100 900", license: "OFL-1.1" },
  { id: "bricolage-grotesque", family: "Bricolage Grotesque", category: "sans", roles: ["display", "body"], fallback: SANS_FALLBACK, file: "/fonts/bricolage-grotesque/bricolage-grotesque-variable.woff2", weight: "200 800", license: "OFL-1.1" },
  { id: "dm-sans", family: "DM Sans", category: "sans", roles: ["display", "body"], fallback: SANS_FALLBACK, file: "/fonts/dm-sans/dm-sans-variable.woff2", weight: "100 1000", license: "OFL-1.1" },
  { id: "space-grotesk", family: "Space Grotesk", category: "sans", roles: ["display", "body"], fallback: SANS_FALLBACK, file: "/fonts/space-grotesk/space-grotesk-variable.woff2", weight: "300 700", license: "OFL-1.1" },
  { id: "fraunces", family: "Fraunces", category: "serif", roles: ["display", "body"], fallback: SERIF_FALLBACK, file: "/fonts/fraunces/fraunces-variable.woff2", weight: "100 900", license: "OFL-1.1" },
  { id: "dm-serif-display", family: "DM Serif Display", category: "serif", roles: ["display"], fallback: SERIF_FALLBACK, file: "/fonts/dm-serif-display/dm-serif-display-400.woff2", weight: "400", license: "OFL-1.1" },
  { id: "anton", family: "Anton", category: "display", roles: ["display"], fallback: `Impact, "Arial Narrow Bold", ${SANS_FALLBACK}`, file: "/fonts/anton/anton-400.woff2", weight: "400", license: "OFL-1.1" },
  { id: "shrikhand", family: "Shrikhand", category: "display", roles: ["display"], fallback: `"Cooper Black", ${SERIF_FALLBACK}`, file: "/fonts/shrikhand/shrikhand-400.woff2", weight: "400", license: "OFL-1.1" },
  { id: "system-sans", family: "system-ui", category: "sans", roles: ["display", "body"], fallback: SANS_FALLBACK, license: "system" },
  { id: "system-serif", family: "Georgia", category: "serif", roles: ["display", "body"], fallback: SERIF_FALLBACK, license: "system" },
  { id: "system-mono", family: "ui-monospace", category: "mono", roles: ["display", "body"], fallback: MONO_FALLBACK, license: "system" },
];

/** Defaults equal the token stack's primary family, so they emit no override. */
export const DEFAULT_FONT_DISPLAY = "inter";
export const DEFAULT_FONT_BODY = "inter";

/** Values of the retired single `font` setting and their registry replacement. */
export const LEGACY_FONT_MAP: Readonly<Record<string, string>> = {
  "sans-serif": DEFAULT_FONT_BODY,
  serif: "system-serif",
  monospace: "system-mono",
};

export function fontIdsFor(role: FontRole): string[] {
  return FONT_REGISTRY.filter((font) => font.roles.includes(role)).map((font) => font.id);
}

export function findFont(id: string): FontDefinition | undefined {
  return FONT_REGISTRY.find((font) => font.id === id);
}

function quoteFamily(family: string): string {
  return /^(system-ui|ui-monospace|Georgia)$/.test(family) ? family : `"${family}"`;
}

/** Complete `font-family` value for a registry ID (unknown IDs throw). */
export function fontStack(id: string): string {
  const font = findFont(id);
  if (!font) throw new Error(`Unknown font: ${id}`);
  return `${quoteFamily(font.family)}, ${font.fallback}`;
}

/** Self-hosted faces the selected fonts need, deduplicated. */
export function selectedFontFiles(ids: readonly string[]): FontDefinition[] {
  const seen = new Set<string>();
  const result: FontDefinition[] = [];
  for (const id of ids) {
    const font = findFont(id);
    if (!font?.file || seen.has(font.id)) continue;
    seen.add(font.id);
    result.push(font);
  }
  return result;
}

/**
 * `@font-face` rules for the selected IDs only. Content comes from the static
 * registry, never from merchant input, so it is safe to inline in a `<style>`.
 */
export function fontFaceCss(ids: readonly string[]): string {
  return selectedFontFiles(ids)
    .map(
      (font) =>
        `@font-face{font-family:"${font.family}";src:url("${font.file}") format("woff2");font-weight:${font.weight ?? "400"};font-style:normal;font-display:swap}`,
    )
    .join("");
}

/** `<link rel="preload">` descriptors for the selected faces. */
export function fontPreloads(ids: readonly string[]): { rel: "preload"; href: string; as: "font"; type: "font/woff2"; crossOrigin: "anonymous" }[] {
  return selectedFontFiles(ids).map((font) => ({
    rel: "preload",
    href: font.file!,
    as: "font",
    type: "font/woff2",
    crossOrigin: "anonymous",
  }));
}
