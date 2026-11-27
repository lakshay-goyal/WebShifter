/** Strict field readers shared by the product and collection page layouts. */

export function layoutFail(scope: string, message: string): never {
  throw new Error(`Invalid ${scope} layout: ${message}`);
}

export function layoutObject(
  scope: string,
  value: unknown,
  path: string,
  allowed: readonly string[],
): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    layoutFail(scope, `${path} must be an object`);
  }
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) layoutFail(scope, `${path} has unknown property ${key}`);
  }
  return value as Record<string, unknown>;
}

export function layoutText(
  scope: string,
  value: unknown,
  path: string,
  max = 200,
): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
    layoutFail(scope, `${path} must contain 1–${max} characters`);
  }
  return value.trim();
}

export function layoutChoice<T extends string>(
  scope: string,
  value: unknown,
  allowed: readonly T[],
  path: string,
): T | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !(allowed as readonly string[]).includes(value)) {
    layoutFail(scope, `${path} must be one of ${allowed.join(", ")}`);
  }
  return value as T;
}

export function layoutInteger(
  scope: string,
  value: unknown,
  path: string,
  min: number,
  max: number,
): number | undefined {
  if (value === undefined) return undefined;
  if (!Number.isInteger(value) || Number(value) < min || Number(value) > max) {
    layoutFail(scope, `${path} must be an integer from ${min} to ${max}`);
  }
  return Number(value);
}

export function layoutMedia(scope: string, value: unknown, path: string): string | undefined {
  const result = layoutText(scope, value, path, 2000);
  if (result !== undefined && (!URL.canParse(result) || new URL(result).protocol !== "https:")) {
    layoutFail(scope, `${path} must be an HTTPS media URL`);
  }
  return result;
}

export function layoutLocalPath(scope: string, value: unknown, path: string): string | undefined {
  const result = layoutText(scope, value, path, 1000);
  if (result !== undefined && !/^\/(?!\/)[^\\\s]*$/.test(result)) {
    layoutFail(scope, `${path} must be a local path`);
  }
  return result;
}

export function layoutHexList(scope: string, value: unknown, path: string): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length < 1 || value.length > 8) {
    layoutFail(scope, `${path} must list 1–8 colours`);
  }
  return value.map((color, index) => {
    if (typeof color !== "string" || !/^#[0-9a-f]{6}$/i.test(color)) {
      layoutFail(scope, `${path}[${index}] must be a #rrggbb colour`);
    }
    return color.toLowerCase();
  });
}

export interface LayoutImage {
  image: string;
  imageAlt: string;
}

/** Image lists for lookbooks: every image needs written alt text. */
export function layoutImages(scope: string, value: unknown, path: string): LayoutImage[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 8) {
    layoutFail(scope, `${path} must list 1–8 images`);
  }
  return value.map((entry, index) => {
    const itemPath = `${path}[${index}]`;
    const input = layoutObject(scope, entry, itemPath, ["image", "imageAlt"]);
    return {
      image: layoutMedia(scope, input.image, `${itemPath}.image`) ?? layoutFail(scope, `${itemPath}.image is required`),
      imageAlt: layoutText(scope, input.imageAlt, `${itemPath}.imageAlt`, 300) ?? layoutFail(scope, `${itemPath}.imageAlt is required`),
    };
  });
}

/** Parses an empty value as the default and otherwise a version-1 JSON document. */
export function parseLayoutDocument(scope: string, value: string): Record<string, unknown> | null {
  const input = value.trim();
  if (!input) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(input);
  } catch {
    layoutFail(scope, "must be empty (default) or valid JSON");
  }
  const root = layoutObject(scope, parsed, "layout", ["version", "modules"]);
  if (root.version !== 1) layoutFail(scope, "unsupported version");
  if (!Array.isArray(root.modules) || root.modules.length < 1 || root.modules.length > 16) {
    layoutFail(scope, "modules must list 1–16 entries");
  }
  return root;
}
