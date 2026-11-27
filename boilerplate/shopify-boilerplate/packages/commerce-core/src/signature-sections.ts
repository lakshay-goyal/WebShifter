/**
 * Per-client signature sections.
 *
 * A signature section is a bespoke, art-directed composition built for one
 * client (a product exploding out of a fruit splash, a sticker-covered can
 * line-up, a hand-drawn landscape hero). The boilerplate cannot know these in
 * advance, so it ships an EMPTY registry: `theme/signature-sections.json`.
 * A client build adds an entry there plus a renderer in
 * `apps/storefront/app/components/signature/` (see that README). The home
 * layout then accepts `{ "type": "signature", "signature": "<id>", "fields": {…} }`
 * and validates every merchant-editable field against the entry, so the admin
 * contract stays strict even for bespoke design.
 */
import registryJson from "./theme/signature-sections.json";

export type SignatureFieldType = "text" | "richtext" | "media" | "link" | "color";

export interface SignatureFieldDefinition {
  type: SignatureFieldType;
  label: string;
  required?: boolean;
  /** Maximum characters for text/richtext. Defaults to 500 / 4000. */
  max?: number;
}

export interface SignatureSectionDefinition {
  id: string;
  title: string;
  description: string;
  fields: Record<string, SignatureFieldDefinition>;
}

export interface SignatureRegistry {
  version: 1;
  sections: SignatureSectionDefinition[];
}

const FIELD_TYPES = new Set<SignatureFieldType>(["text", "richtext", "media", "link", "color"]);
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const FIELD_KEY = /^[a-z][a-zA-Z0-9]{0,39}$/;

function fail(message: string): never {
  throw new Error(`Invalid signature registry: ${message}`);
}

/** Validates a registry document; used for the bundled file and in tests. */
export function parseSignatureRegistry(value: unknown): SignatureRegistry {
  if (typeof value !== "object" || value === null || Array.isArray(value)) fail("root must be an object");
  const root = value as Record<string, unknown>;
  if (root.version !== 1) fail("version must be 1");
  if (!Array.isArray(root.sections)) fail("sections must be an array");
  const ids = new Set<string>();
  const sections = root.sections.map((entry, index): SignatureSectionDefinition => {
    const path = `sections[${index}]`;
    if (typeof entry !== "object" || entry === null) fail(`${path} must be an object`);
    const section = entry as Record<string, unknown>;
    for (const key of Object.keys(section))
      if (!["id", "title", "description", "fields"].includes(key)) fail(`${path} has unknown property ${key}`);
    if (typeof section.id !== "string" || !ID.test(section.id)) fail(`${path}.id must be kebab-case`);
    if (ids.has(section.id)) fail(`${path}.id ${section.id} is duplicated`);
    ids.add(section.id);
    if (typeof section.title !== "string" || !section.title.trim()) fail(`${path}.title is required`);
    if (typeof section.description !== "string") fail(`${path}.description is required`);
    if (typeof section.fields !== "object" || section.fields === null || Array.isArray(section.fields))
      fail(`${path}.fields must be an object`);
    const fields: Record<string, SignatureFieldDefinition> = {};
    for (const [key, raw] of Object.entries(section.fields as Record<string, unknown>)) {
      if (!FIELD_KEY.test(key)) fail(`${path}.fields.${key} must be a camelCase key`);
      const field = raw as Record<string, unknown>;
      if (!FIELD_TYPES.has(field?.type as SignatureFieldType)) fail(`${path}.fields.${key}.type is not supported`);
      if (typeof field.label !== "string" || !field.label.trim()) fail(`${path}.fields.${key}.label is required`);
      if (field.max !== undefined && (!Number.isInteger(field.max) || Number(field.max) < 1 || Number(field.max) > 4000))
        fail(`${path}.fields.${key}.max must be 1–4000`);
      fields[key] = {
        type: field.type as SignatureFieldType,
        label: field.label,
        required: field.required === true,
        max: field.max as number | undefined,
      };
    }
    return { id: section.id, title: section.title, description: section.description, fields };
  });
  return { version: 1, sections };
}

export const SIGNATURE_REGISTRY: SignatureRegistry = parseSignatureRegistry(registryJson);
