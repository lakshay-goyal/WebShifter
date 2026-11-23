/**
 * Versioned, merchant-owned landing-page composition.
 *
 * The legacy comma-separated section list remains valid. Structured layouts
 * allow repeated section families with stable IDs and independently validated
 * content. Components and adapters—not this package—resolve live commerce data.
 */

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
] as const;

export type HomeSectionType = (typeof HOME_SECTION_TYPES)[number];

export const HOME_SECTION_VARIANTS: Record<
  HomeSectionType,
  readonly string[]
> = {
  hero: ["split", "centered", "overlay", "minimal", "compact"],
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
};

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
const TONES = new Set(["transparent", "surface", "muted", "brand", "contrast"]);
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
  if (section.variant && !HOME_SECTION_VARIANTS[section.type].includes(section.variant)) {
    fail(`${path}.variant ${section.variant} is not supported for ${section.type}`);
  }
}

function parseSection(value: unknown, index: number): HomeLayoutSection {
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
    items: rawItems.map((item, itemIndex) => parseItem(item, itemIndex, path)),
  };
  validateContent(section, path);
  return section;
}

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

export function parseHomeLayout(value: string): HomeLayout {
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
  const sections = root.sections.map(parseSection);
  const ids = sections.map((section) => section.id);
  if (new Set(ids).size !== ids.length) fail("section IDs must be unique");
  return { version: HOME_LAYOUT_VERSION, sections };
}
