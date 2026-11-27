/**
 * Versioned, merchant-owned landing-page composition.
 *
 * The legacy comma-separated section list remains valid. Structured layouts
 * allow repeated section families with stable IDs and independently validated
 * content. Components and adapters—not this package—resolve live commerce data.
 *
 * Art direction lives in the layout too: every section may carry a validated
 * `background` (tone, colour block, image or gradient), shaped `divider` edges
 * and up to six `decorations` (stickers, badges, motifs). Bespoke per-client
 * compositions use the `signature` type, validated against
 * `theme/signature-sections.json` (empty by default).
 */
import {
  SIGNATURE_REGISTRY,
  type SignatureRegistry,
} from "./signature-sections";

export const HOME_LAYOUT_VERSION = 1 as const;
export const HOME_SECTION_TYPES = [
  "hero",
  "products",
  "collections",
  "features",
  "story",
  "campaign",
  "logos",
  "testimonials",
  "faq",
  "newsletter",
  "marquee",
  "spotlight",
  "signature",
] as const;

export type HomeSectionType = (typeof HOME_SECTION_TYPES)[number];

export const HOME_SECTION_VARIANTS: Record<
  HomeSectionType,
  readonly string[]
> = {
  hero: ["split", "centered", "overlay", "minimal", "compact", "layered"],
  products: ["grid", "rail"],
  collections: ["grid", "mosaic", "rail", "minimal"],
  features: ["minimal", "cards", "bordered", "icon-left"],
  story: ["alternating", "stacked", "editorial"],
  campaign: ["split", "overlay", "banner"],
  logos: ["grid", "rail", "inline"],
  testimonials: ["quote", "card", "grid"],
  faq: ["stacked", "split"],
  newsletter: ["inline", "split", "card"],
  marquee: ["static", "scroll", "motion"],
  spotlight: ["split", "stacked", "editorial"],
  signature: ["default"],
};

export const SECTION_TONES = ["transparent", "surface", "muted", "brand", "contrast"] as const;
export type SectionToneName = (typeof SECTION_TONES)[number];
export const DIVIDER_SHAPES = ["none", "wave", "drip", "blob", "zigzag", "curve"] as const;
export type DividerShape = (typeof DIVIDER_SHAPES)[number];
export const DECORATION_KINDS = ["sticker", "badge", "motif"] as const;
export const DECORATION_MOTIFS = ["star", "burst", "squiggle", "circle", "leaf", "sparkle", "arrow"] as const;
export const DECORATION_POSITIONS = [
  "top-start",
  "top-center",
  "top-end",
  "center-start",
  "center-end",
  "bottom-start",
  "bottom-center",
  "bottom-end",
] as const;
export const DECORATION_SIZES = ["sm", "md", "lg"] as const;
export const DECORATION_TONES = ["brand", "contrast", "surface", "accent"] as const;

export type SectionBackground =
  | { kind: "tone"; tone: SectionToneName }
  | { kind: "color-block"; color: string; foreground?: string }
  | { kind: "image"; image: string; imageAlt?: string; overlay?: number; foreground?: string }
  | { kind: "gradient"; from: string; to: string; angle?: number; foreground?: string };

export interface SectionDivider {
  top?: DividerShape;
  bottom?: DividerShape;
}

export interface SectionDecoration {
  id?: string;
  kind: (typeof DECORATION_KINDS)[number];
  text?: string;
  motif?: (typeof DECORATION_MOTIFS)[number];
  image?: string;
  imageAlt?: string;
  position: (typeof DECORATION_POSITIONS)[number];
  /** Degrees, -45 to 45. */
  rotate?: number;
  size?: (typeof DECORATION_SIZES)[number];
  tone?: (typeof DECORATION_TONES)[number];
}

export interface HomeLayoutItem {
  id?: string;
  title?: string;
  description?: string;
  image?: string;
  imageAlt?: string;
  actionLabel?: string;
  actionUrl?: string;
  question?: string;
  answer?: string;
  quote?: string;
  author?: string;
  role?: string;
}

export interface HomeLayoutSection {
  id: string;
  type: HomeSectionType;
  enabled: boolean;
  variant?: string;
  tone?: "transparent" | "surface" | "muted" | "brand" | "contrast";
  title?: string;
  eyebrow?: string;
  description?: string;
  offer?: string;
  legalText?: string;
  actionLabel?: string;
  actionUrl?: string;
  formAction?: string;
  image?: string;
  imageAlt?: string;
  mediaPosition?: "start" | "end";
  productHandle?: string;
  limit?: number;
  columns?: 2 | 3 | 4;
  /** Large decorative word set behind a `layered` hero's product cutout. */
  backdropText?: string;
  /** Products sections: colour-blocked card fields, cycled in order. */
  cardTones?: string[];
  background?: SectionBackground;
  divider?: SectionDivider;
  decorations?: SectionDecoration[];
  /** Signature sections: registry ID and its validated merchant fields. */
  signature?: string;
  fields?: Record<string, string>;
  items: HomeLayoutItem[];
}

export interface HomeLayout {
  version: typeof HOME_LAYOUT_VERSION;
  sections: HomeLayoutSection[];
}

const SECTION_KEYS = new Set([
  "id",
  "type",
  "enabled",
  "variant",
  "tone",
  "title",
  "eyebrow",
  "description",
  "offer",
  "legalText",
  "actionLabel",
  "actionUrl",
  "formAction",
  "image",
  "imageAlt",
  "mediaPosition",
  "productHandle",
  "limit",
  "columns",
  "backdropText",
  "cardTones",
  "background",
  "divider",
  "decorations",
  "signature",
  "fields",
  "items",
]);
const ITEM_KEYS = new Set([
  "id",
  "title",
  "description",
  "image",
  "imageAlt",
  "actionLabel",
  "actionUrl",
  "question",
  "answer",
  "quote",
  "author",
  "role",
]);
const TONES = new Set<string>(SECTION_TONES);
const HEX = /^#[0-9a-f]{6}$/i;
/**
 * Stickers and badges are visible claims. Ratings, review counts and urgency
 * timers must come from real data components, never from decorative copy.
 */
const UNSUPPORTED_CLAIM =
  /★|☆|\b\d(?:[.,]\d)?\s*(?:\/\s*5|stars?)\b|\b\d[\d,.]*\+?\s*(?:reviews?|ratings?)\b|\b(?:ends|ending)\s+(?:in|soon|tonight)\b|\bonly\s+\d+\s+left\b|\bcountdown\b/i;
const LEGACY_TYPES = new Set<HomeSectionType>(["hero", "products", "collections"]);

function fail(message: string): never {
  throw new Error(`Invalid home layout: ${message}`);
}

function object(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    fail(`${path} must be an object`);
  }
  return value as Record<string, unknown>;
}

function knownKeys(
  value: Record<string, unknown>,
  allowed: Set<string>,
  path: string,
): void {
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) fail(`${path} has unknown property ${key}`);
  }
}

function text(
  value: unknown,
  path: string,
  max = 500,
  required = false,
): string | undefined {
  if (value === undefined && !required) return undefined;
  if (typeof value !== "string") fail(`${path} must be a string`);
  const result = value.trim();
  if ((required && !result) || result.length > max) {
    fail(`${path} must contain 1–${max} characters`);
  }
  return result;
}

function localPath(value: unknown, path: string): string | undefined {
  const result = text(value, path, 1000);
  if (result !== undefined && !/^\/(?!\/)[^\\\s]*$/.test(result)) {
    fail(`${path} must be a local path`);
  }
  return result;
}

function mediaUrl(value: unknown, path: string): string | undefined {
  const result = text(value, path, 2000);
  if (result === undefined) return undefined;
  if (!URL.canParse(result) || new URL(result).protocol !== "https:") {
    fail(`${path} must be an HTTPS media URL`);
  }
  return result;
}

function secureEndpoint(value: unknown, path: string): string | undefined {
  const result = text(value, path, 2000);
  if (result === undefined) return undefined;
  if (!URL.canParse(result) || new URL(result).protocol !== "https:") {
    fail(`${path} must be an HTTPS provider endpoint`);
  }
  return result;
}

function identifier(value: unknown, path: string): string {
  const result = text(value, path, 64, true)!;
  if (!/^[a-z0-9][a-z0-9-]*$/.test(result)) {
    fail(`${path} must be a lowercase kebab-case ID`);
  }
  return result;
}

function optionalId(value: unknown, path: string): string | undefined {
  return value === undefined ? undefined : identifier(value, path);
}

function hex(value: unknown, path: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !HEX.test(value)) fail(`${path} must be a #rrggbb colour`);
  return value.toLowerCase();
}

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(color: string): number {
  const n = Number.parseInt(color.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

/** WCAG 2 contrast ratio between two #rrggbb colours. */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Readable text colour for a colour field: near-black or white, whichever contrasts more. */
export function readableForeground(background: string): string {
  return contrastRatio(background, "#111111") >= contrastRatio(background, "#ffffff") ? "#111111" : "#ffffff";
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], path: string): T | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !(allowed as readonly string[]).includes(value)) {
    fail(`${path} must be one of ${allowed.join(", ")}`);
  }
  return value as T;
}

function integer(value: unknown, path: string, min: number, max: number): number | undefined {
  if (value === undefined) return undefined;
  if (!Number.isInteger(value) || Number(value) < min || Number(value) > max) {
    fail(`${path} must be an integer from ${min} to ${max}`);
  }
  return Number(value);
}

const BACKGROUND_KEYS: Record<SectionBackground["kind"], string[]> = {
  tone: ["kind", "tone"],
  "color-block": ["kind", "color", "foreground"],
  image: ["kind", "image", "imageAlt", "overlay", "foreground"],
  gradient: ["kind", "from", "to", "angle", "foreground"],
};

/** Minimum scrim opacity (percent) behind text on an image background. */
export const MIN_IMAGE_OVERLAY = 45;

function parseBackground(value: unknown, path: string): SectionBackground | undefined {
  if (value === undefined) return undefined;
  const input = object(value, path);
  const kind =
    oneOf(input.kind, ["tone", "color-block", "image", "gradient"] as const, `${path}.kind`) ??
    fail(`${path}.kind is required`);
  knownKeys(input, new Set(BACKGROUND_KEYS[kind]), path);
  const foreground = hex(input.foreground, `${path}.foreground`);
  const requireContrast = (field: string, color: string) => {
    if (foreground && contrastRatio(color, foreground) < 4.5) {
      fail(`${path}.foreground must reach 4.5:1 contrast against ${field}`);
    }
  };
  switch (kind) {
    case "tone":
      return {
        kind,
        tone: oneOf(input.tone, SECTION_TONES, `${path}.tone`) ?? fail(`${path}.tone is required`),
      };
    case "color-block": {
      const color = hex(input.color, `${path}.color`) ?? fail(`${path}.color is required`);
      requireContrast("color", color);
      return { kind, color, foreground };
    }
    case "image": {
      const image = mediaUrl(input.image, `${path}.image`) ?? fail(`${path}.image is required`);
      // Every section draws text over its background, on a black scrim of this
      // opacity (percent). Below 45% white text over a light photo fails
      // contrast, so 45 is the floor (and the renderers' default).
      requireContrast("the black image scrim", "#000000");
      return {
        kind,
        image,
        imageAlt: text(input.imageAlt, `${path}.imageAlt`, 300),
        overlay: integer(input.overlay, `${path}.overlay`, MIN_IMAGE_OVERLAY, 85),
        foreground,
      };
    }
    case "gradient": {
      const from = hex(input.from, `${path}.from`) ?? fail(`${path}.from is required`);
      const to = hex(input.to, `${path}.to`) ?? fail(`${path}.to is required`);
      requireContrast("from", from);
      requireContrast("to", to);
      return { kind, from, to, angle: integer(input.angle, `${path}.angle`, 0, 360), foreground };
    }
  }
}

function parseDivider(value: unknown, path: string): SectionDivider | undefined {
  if (value === undefined) return undefined;
  const input = object(value, path);
  knownKeys(input, new Set(["top", "bottom"]), path);
  return {
    top: oneOf(input.top, DIVIDER_SHAPES, `${path}.top`),
    bottom: oneOf(input.bottom, DIVIDER_SHAPES, `${path}.bottom`),
  };
}

const DECORATION_KEYS = new Set([
  "id",
  "kind",
  "text",
  "motif",
  "image",
  "imageAlt",
  "position",
  "rotate",
  "size",
  "tone",
]);

function parseDecorations(value: unknown, path: string): SectionDecoration[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) fail(`${path} must be an array`);
  if (value.length > 6) fail(`${path} cannot exceed 6 entries`);
  return value.map((entry, index) => {
    const itemPath = `${path}[${index}]`;
    const input = object(entry, itemPath);
    knownKeys(input, DECORATION_KEYS, itemPath);
    const kind =
      oneOf(input.kind, DECORATION_KINDS, `${itemPath}.kind`) ?? fail(`${itemPath}.kind is required`);
    const decoration: SectionDecoration = {
      id: optionalId(input.id, `${itemPath}.id`),
      kind,
      text: text(input.text, `${itemPath}.text`, 40),
      motif: oneOf(input.motif, DECORATION_MOTIFS, `${itemPath}.motif`),
      image: mediaUrl(input.image, `${itemPath}.image`),
      imageAlt: text(input.imageAlt, `${itemPath}.imageAlt`, 300),
      position:
        oneOf(input.position, DECORATION_POSITIONS, `${itemPath}.position`) ??
        fail(`${itemPath}.position is required`),
      rotate: integer(input.rotate, `${itemPath}.rotate`, -45, 45),
      size: oneOf(input.size, DECORATION_SIZES, `${itemPath}.size`),
      tone: oneOf(input.tone, DECORATION_TONES, `${itemPath}.tone`),
    };
    if (kind === "motif" && !decoration.motif && !decoration.image) {
      fail(`${itemPath} motifs require a motif or image`);
    }
    if (kind !== "motif" && !decoration.text) fail(`${itemPath} ${kind}s require text`);
    if (decoration.image && decoration.imageAlt === undefined) {
      fail(`${itemPath}.imageAlt is required with an image (use "" when purely decorative)`);
    }
    if (decoration.text && UNSUPPORTED_CLAIM.test(decoration.text)) {
      fail(`${itemPath}.text must not assert ratings, review counts or urgency; render real data instead`);
    }
    for (const key of Object.keys(decoration) as (keyof SectionDecoration)[]) {
      if (decoration[key] === undefined) delete decoration[key];
    }
    return decoration;
  });
}

function parseCardTones(value: unknown, path: string): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length < 1 || value.length > 8) {
    fail(`${path} must list 1–8 colours`);
  }
  return value.map((color, index) => {
    const tone = hex(color, `${path}[${index}]`)!;
    // Card text (title, price) is drawn in readableForeground(tone).
    if (contrastRatio(tone, readableForeground(tone)) < 4.5) {
      fail(`${path}[${index}] ${tone} cannot reach 4.5:1 contrast with black or white text; pick a lighter or darker tone`);
    }
    return tone;
  });
}

function parseSignature(
  input: Record<string, unknown>,
  path: string,
  registry: SignatureRegistry,
): Pick<HomeLayoutSection, "signature" | "fields"> {
  if (input.signature === undefined && input.fields === undefined) return {};
  if (input.type !== "signature") {
    fail(`${path}.signature and fields are only supported for signature sections`);
  }
  const id = identifier(input.signature, `${path}.signature`);
  const definition = registry.sections.find((entry) => entry.id === id);
  if (!definition) {
    fail(`${path}.signature ${id} is not registered in theme/signature-sections.json`);
  }
  const raw = input.fields === undefined ? {} : object(input.fields, `${path}.fields`);
  knownKeys(raw, new Set(Object.keys(definition.fields)), `${path}.fields`);
  const fields: Record<string, string> = {};
  for (const [key, field] of Object.entries(definition.fields)) {
    const fieldPath = `${path}.fields.${key}`;
    const value =
      field.type === "media"
        ? mediaUrl(raw[key], fieldPath)
        : field.type === "link"
          ? localPath(raw[key], fieldPath)
          : field.type === "color"
            ? hex(raw[key], fieldPath)
            : text(raw[key], fieldPath, field.max ?? (field.type === "richtext" ? 4000 : 500));
    if (field.required && !value) fail(`${fieldPath} is required`);
    if (value !== undefined) fields[key] = value;
  }
  return { signature: id, fields };
}

function parseItem(value: unknown, index: number, path: string): HomeLayoutItem {
  const itemPath = `${path}.items[${index}]`;
  const input = object(value, itemPath);
  knownKeys(input, ITEM_KEYS, itemPath);
  return {
    id: optionalId(input.id, `${itemPath}.id`),
    title: text(input.title, `${itemPath}.title`),
    description: text(input.description, `${itemPath}.description`, 4000),
    image: mediaUrl(input.image, `${itemPath}.image`),
    imageAlt: text(input.imageAlt, `${itemPath}.imageAlt`, 300),
    actionLabel: text(input.actionLabel, `${itemPath}.actionLabel`, 120),
    actionUrl: localPath(input.actionUrl, `${itemPath}.actionUrl`),
    question: text(input.question, `${itemPath}.question`),
    answer: text(input.answer, `${itemPath}.answer`, 4000),
    quote: text(input.quote, `${itemPath}.quote`, 4000),
    author: text(input.author, `${itemPath}.author`, 200),
    role: text(input.role, `${itemPath}.role`, 200),
  };
}

function validateContent(section: HomeLayoutSection, path: string): void {
  const itemText = (key: "title" | "question" | "quote", label: string) => {
    if (section.items.some((item) => !item[key])) {
      fail(`${path} items require ${label}`);
    }
  };
  if (["features", "story", "logos", "marquee"].includes(section.type)) {
    itemText("title", "title");
  }
  if (section.type === "faq") itemText("question", "question");
  if (section.type === "testimonials") itemText("quote", "quote");
  if (section.type === "faq" && section.items.some((item) => !item.answer)) {
    fail(`${path} FAQ items require answer`);
  }
  if (section.type === "testimonials" && section.items.some((item) => !item.author)) {
    fail(`${path} testimonial items require author attribution`);
  }
  if (section.type === "logos" && section.items.some((item) => !item.image && !item.title)) {
    fail(`${path} logo items require an image or text title`);
  }
  if (section.type !== "newsletter" && section.formAction !== undefined) {
    fail(`${path}.formAction is only supported for newsletter sections`);
  }
  if (section.type !== "campaign" && (section.offer !== undefined || section.legalText !== undefined)) {
    fail(`${path}.offer and legalText are only supported for campaign sections`);
  }
  if (["campaign", "newsletter"].includes(section.type) && !section.title) {
    fail(`${path}.title is required for ${section.type} sections`);
  }
  if (section.type === "newsletter" && !section.formAction) {
    fail(`${path}.formAction is required; never render a fake subscription form`);
  }
  if (section.type !== "spotlight" && section.productHandle !== undefined) {
    fail(`${path}.productHandle is only supported for spotlight sections`);
  }
  if (section.productHandle && !/^[a-z0-9][a-z0-9-]*$/.test(section.productHandle)) {
    fail(`${path}.productHandle must be a lowercase product handle`);
  }
  if (section.type === "signature" && !section.signature) {
    fail(`${path}.signature is required for signature sections`);
  }
  if (section.type !== "products" && section.cardTones !== undefined) {
    fail(`${path}.cardTones is only supported for products sections`);
  }
  if (
    section.backdropText !== undefined &&
    !(section.type === "hero" && section.variant === "layered")
  ) {
    fail(`${path}.backdropText is only supported for layered hero sections`);
  }
  if (section.type === "hero" && section.variant === "layered" && !section.image) {
    fail(`${path}.image (a product cutout) is required for layered heroes`);
  }
  if (section.background?.kind === "tone" && section.tone !== undefined) {
    fail(`${path} sets both tone and a tone background; use one`);
  }
  if (section.variant && !HOME_SECTION_VARIANTS[section.type].includes(section.variant)) {
    fail(`${path}.variant ${section.variant} is not supported for ${section.type}`);
  }
}

function parseSection(
  value: unknown,
  index: number,
  registry: SignatureRegistry,
): HomeLayoutSection {
  const path = `sections[${index}]`;
  const input = object(value, path);
  knownKeys(input, SECTION_KEYS, path);
  const id = identifier(input.id, `${path}.id`);
  const typeValue = text(input.type, `${path}.type`, 40, true)!;
  if (!(HOME_SECTION_TYPES as readonly string[]).includes(typeValue)) {
    fail(`${path}.type ${typeValue} is not supported`);
  }
  const type = typeValue as HomeSectionType;
  if (input.enabled !== undefined && typeof input.enabled !== "boolean") {
    fail(`${path}.enabled must be a boolean`);
  }
  if (input.limit !== undefined) {
    if (!Number.isInteger(input.limit) || Number(input.limit) < 1 || Number(input.limit) > 24) {
      fail(`${path}.limit must be an integer from 1 to 24`);
    }
  }
  if (input.columns !== undefined && ![2, 3, 4].includes(Number(input.columns))) {
    fail(`${path}.columns must be 2, 3 or 4`);
  }
  if (input.tone !== undefined && !TONES.has(String(input.tone))) {
    fail(`${path}.tone is not supported`);
  }
  if (
    input.mediaPosition !== undefined &&
    !["start", "end"].includes(String(input.mediaPosition))
  ) {
    fail(`${path}.mediaPosition must be start or end`);
  }
  if (input.items !== undefined && !Array.isArray(input.items)) {
    fail(`${path}.items must be an array`);
  }
  const rawItems = (input.items as unknown[] | undefined) ?? [];
  if (rawItems.length > 24) fail(`${path}.items cannot exceed 24 entries`);
  const section: HomeLayoutSection = {
    id,
    type,
    enabled: input.enabled !== false,
    variant: text(input.variant, `${path}.variant`, 40),
    tone: text(input.tone, `${path}.tone`, 40) as HomeLayoutSection["tone"],
    title: text(input.title, `${path}.title`),
    eyebrow: text(input.eyebrow, `${path}.eyebrow`, 200),
    description: text(input.description, `${path}.description`, 4000),
    offer: text(input.offer, `${path}.offer`),
    legalText: text(input.legalText, `${path}.legalText`, 2000),
    actionLabel: text(input.actionLabel, `${path}.actionLabel`, 120),
    actionUrl: localPath(input.actionUrl, `${path}.actionUrl`),
    formAction: secureEndpoint(input.formAction, `${path}.formAction`),
    image: mediaUrl(input.image, `${path}.image`),
    imageAlt: text(input.imageAlt, `${path}.imageAlt`, 300),
    mediaPosition: text(input.mediaPosition, `${path}.mediaPosition`, 10) as
      | "start"
      | "end"
      | undefined,
    productHandle: text(input.productHandle, `${path}.productHandle`, 255),
    limit: input.limit as number | undefined,
    columns: input.columns as 2 | 3 | 4 | undefined,
    backdropText: text(input.backdropText, `${path}.backdropText`, 40),
    cardTones: parseCardTones(input.cardTones, `${path}.cardTones`),
    background: parseBackground(input.background, `${path}.background`),
    divider: parseDivider(input.divider, `${path}.divider`),
    decorations: parseDecorations(input.decorations, `${path}.decorations`),
    ...parseSignature(input, path, registry),
    items: rawItems.map((item, itemIndex) => parseItem(item, itemIndex, path)),
  };
  // Keep parsed output identical to the pre-art-direction shape when unused.
  for (const key of ART_DIRECTION_KEYS) {
    if (section[key] === undefined) delete section[key];
  }
  validateContent(section, path);
  return section;
}

const ART_DIRECTION_KEYS = [
  "backdropText",
  "cardTones",
  "background",
  "divider",
  "decorations",
  "signature",
  "fields",
] as const;

function legacyLayout(value: string): HomeLayout {
  const ids = value.split(",");
  if (
    !ids.length ||
    new Set(ids).size !== ids.length ||
    ids.some((type) => !LEGACY_TYPES.has(type as HomeSectionType))
  ) {
    fail("legacy sections must be a unique ordered list of hero, products, collections");
  }
  return {
    version: HOME_LAYOUT_VERSION,
    sections: ids.map((type) => ({
      id: type,
      type: type as HomeSectionType,
      enabled: true,
      items: [],
    })),
  };
}

export function parseHomeLayout(
  value: string,
  registry: SignatureRegistry = SIGNATURE_REGISTRY,
): HomeLayout {
  const input = value.trim();
  if (!input.startsWith("{")) return legacyLayout(input);

  let parsed: unknown;
  try {
    parsed = JSON.parse(input);
  } catch {
    fail("structured sections must be valid JSON");
  }
  const root = object(parsed, "layout");
  knownKeys(root, new Set(["version", "sections"]), "layout");
  if (root.version !== HOME_LAYOUT_VERSION) fail("unsupported version");
  if (!Array.isArray(root.sections) || root.sections.length < 1) {
    fail("sections must be a non-empty array");
  }
  if (root.sections.length > 24) fail("sections cannot exceed 24 entries");
  const sections = root.sections.map((section, index) => parseSection(section, index, registry));
  const ids = sections.map((section) => section.id);
  if (new Set(ids).size !== ids.length) fail("section IDs must be unique");
  return { version: HOME_LAYOUT_VERSION, sections };
}
