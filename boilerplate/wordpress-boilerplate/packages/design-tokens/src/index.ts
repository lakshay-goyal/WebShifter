/**
 * Public types and pure helpers for @agency/design-tokens.
 *
 * This module is intentionally runtime-free at import time: it does not read
 * tokens.json, touch the filesystem, or import generated files. Pass a tokens
 * object to `flattenTokens` when you need CSS custom property names.
 */

export type ColorName =
  | 'base'
  | 'contrast'
  | 'primary'
  | 'primary-hover'
  | 'secondary'
  | 'tertiary'
  | 'muted'
  | 'surface'
  | 'border'
  | 'success'
  | 'danger';

export type SpaceKey = '10' | '20' | '30' | '40' | '50' | '60' | '70' | '80';
export type RadiusKey = 'sm' | 'md' | 'lg' | 'pill';
export type FontKey = 'body' | 'display' | 'mono';
export type TextKey = 'small' | 'medium' | 'large' | 'x-large' | 'xx-large' | 'xxx-large';
export type ShadowKey = 'sm' | 'md' | 'lg';
export type TransitionKey = 'fast' | 'base';
export type ContainerKey = 'narrow' | 'default' | 'wide';

export type TokenGroup =
  | 'color'
  | 'space'
  | 'radius'
  | 'font'
  | 'text'
  | 'shadow'
  | 'transition'
  | 'container';

/** A self-hosted font face. src entries are theme-relative: file:./assets/fonts/<id>/<file>.woff2. */
export interface FontFaceToken {
  fontFamily: string;
  fontWeight?: string;
  fontStyle?: 'normal' | 'italic';
  fontDisplay?: 'swap' | 'fallback' | 'optional';
  src: string[];
}

/** A scalar token such as a colour, font stack, shadow or container width. */
export type ScalarToken = string;

/** A sized token that can carry fluid metadata for WordPress. */
export interface TokenEntry {
  /** Human-readable name used in theme.json presets. */
  name?: string;
  /** Canonical CSS value, e.g. `1rem` or `clamp(2.25rem, 1.8rem + 2.2vw, 3.5rem)`. */
  value: string;
  /** Fluid minimum CSS value. */
  min?: string;
  /** Fluid maximum CSS value. */
  max?: string;
  /** Set false to omit theme.json's `fluid` object for this size. */
  fluid?: boolean;
}

export type TokenValue = ScalarToken | TokenEntry;

export interface BrandTokens {
  name: string;
  /** Prefix for CSS custom properties. Defaults to `agency`. */
  cssPrefix?: string;
  tagline?: string;
}

/**
 * Shape of tokens.json. Client overrides use the same shape with any subset of
 * keys; the generator deep-merges them over the canonical tokens.
 */
export interface DesignTokens {
  $schema?: string;
  brand: BrandTokens;
  color: Record<string, TokenValue>;
  space: Record<string, TokenValue>;
  radius: Record<string, TokenValue>;
  font: Record<string, TokenValue>;
  /** Optional self-hosted woff2 faces keyed by font-family slug; emitted into theme.json fontFace. */
  fontFace?: Partial<Record<FontKey, FontFaceToken[]>>;
  text: Record<string, TokenValue>;
  shadow: Record<string, TokenValue>;
  transition: Record<string, TokenValue>;
  container: Record<string, TokenValue>;
}

export interface FlatToken {
  group: TokenGroup;
  key: string;
  /** Dot path within the tokens object, e.g. `color.primary`. */
  path: string;
  /** CSS custom property, e.g. `--agency-color-primary`. */
  cssVar: string;
  value: ScalarToken;
}

export interface FlattenOptions {
  /** Override the prefix from `tokens.brand.cssPrefix`. */
  prefix?: string;
}

const GROUPS: readonly TokenGroup[] = [
  'color',
  'space',
  'radius',
  'font',
  'text',
  'shadow',
  'transition',
  'container',
];

export function toKebabCase(value: string): string {
  return String(value)
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[_\s]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
}

export function tokenValue(entry: TokenValue): ScalarToken {
  if (typeof entry === 'string') {
    return entry;
  }

  if (entry && typeof entry.value === 'string') {
    return entry.value;
  }

  throw new Error('Invalid token: expected a string or an object with a string "value".');
}

/**
 * Flatten canonical tokens into the CSS variables emitted by the generator.
 * Aliases (for example `--agency-space-md`) are deliberately not included.
 */
export function flattenTokens(
  tokens: DesignTokens,
  options: FlattenOptions = {},
): FlatToken[] {
  const prefix = options.prefix ?? tokens.brand?.cssPrefix ?? 'agency';
  const flattened: FlatToken[] = [];

  for (const group of GROUPS) {
    const entries = tokens[group];
    if (!entries) {
      continue;
    }

    for (const [key, entry] of Object.entries(entries)) {
      flattened.push({
        group,
        key,
        path: `${group}.${key}`,
        cssVar: `--${prefix}-${group}-${toKebabCase(key)}`,
        value: tokenValue(entry),
      });
    }
  }

  return flattened;
}
