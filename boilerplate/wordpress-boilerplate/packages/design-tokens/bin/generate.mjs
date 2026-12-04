#!/usr/bin/env node
/**
 * @agency/design-tokens generator.
 *
 * Reads tokens.json, optionally deep-merges a client override from clients/,
 * and writes CSS custom properties, a WordPress theme.json fragment, React and
 * React Native modules, and a JSON schema.
 *
 * Dependency-free: node:fs, node:path and node:url only.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.resolve(here, '..');

const DEFAULT_TOKENS = path.join(packageRoot, 'tokens.json');
const DEFAULT_OUT = path.join(packageRoot, 'generated');
const CLIENTS_DIR = path.join(packageRoot, 'clients');
/** Self-hosted font registry of the block theme. Every entry becomes a selectable font family. */
const FONT_REGISTRY = path.resolve(
  packageRoot,
  '..',
  '..',
  'wordpress',
  'themes',
  'agency-block-theme',
  'assets',
  'fonts',
  'fonts.json',
);

/** Slugs that must stay in lockstep with wordpress/themes/agency-block-theme/theme.json. */
const EXPECTED_COLOR_SLUGS = [
  'base',
  'contrast',
  'primary',
  'primary-hover',
  'secondary',
  'tertiary',
  'muted',
  'surface',
  'border',
  'border-strong',
  'success',
  'danger',
];
const EXPECTED_FONT_SIZE_SLUGS = [
  'small',
  'medium',
  'large',
  'x-large',
  'xx-large',
  'xxx-large',
];
const EXPECTED_FONT_FAMILY_SLUGS = ['body', 'display', 'mono'];
const EXPECTED_SPACING_SLUGS = ['10', '20', '30', '40', '50', '60', '70', '80'];
const EXPECTED_SHADOW_SLUGS = ['sm', 'md', 'lg'];

const GROUP_ORDER = [
  'color',
  'space',
  'radius',
  'font',
  'text',
  'shadow',
  'transition',
  'container',
];

const SHADOW_NAMES = { sm: 'Small', md: 'Medium', lg: 'Large' };

/**
 * Short semantic aliases emitted alongside the canonical WordPress slugs.
 * They never replace a preset slug; they only add convenient CSS variables.
 */
const ALIASES = [
  { group: 'space', from: '10', to: '2xs' },
  { group: 'space', from: '20', to: 'xs' },
  { group: 'space', from: '30', to: 'sm' },
  { group: 'space', from: '40', to: 'md' },
  { group: 'space', from: '50', to: 'lg' },
  { group: 'space', from: '60', to: 'xl' },
  { group: 'space', from: '70', to: '2xl' },
  { group: 'space', from: '80', to: '3xl' },
  { group: 'text', from: 'small', to: 'sm' },
  { group: 'text', from: 'medium', to: 'md' },
  { group: 'text', from: 'large', to: 'lg' },
  { group: 'text', from: 'x-large', to: 'xl' },
  { group: 'text', from: 'xx-large', to: '2xl' },
  { group: 'text', from: 'xxx-large', to: '3xl' },
];

/* -------------------------------------------------------------------------- */
/* CLI                                                                        */
/* -------------------------------------------------------------------------- */

function printHelp() {
  console.log(`Usage: node bin/generate.mjs [options]

Options:
  --out <dir>       Output directory. Default: ${path.relative(process.cwd(), DEFAULT_OUT) || '.'}
  --tokens <file>   Canonical tokens file. Default: ${path.relative(process.cwd(), DEFAULT_TOKENS)}
  --client <file>   Client override. Accepts a path or a name from clients/.
                    Example: --client example-brand
  --help, -h        Show this help.

Examples:
  node packages/design-tokens/bin/generate.mjs
  node packages/design-tokens/bin/generate.mjs --client example-brand
  node packages/design-tokens/bin/generate.mjs --client clients/acme.json --out generated/acme
`);
}

function parseArgs(argv) {
  const args = {
    out: DEFAULT_OUT,
    tokens: DEFAULT_TOKENS,
    client: null,
    help: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === '--help' || arg === '-h') {
      args.help = true;
      continue;
    }

    const inline = arg.match(/^--(out|tokens|client)=(.*)$/);
    if (inline) {
      args[inline[1]] = inline[2];
      continue;
    }

    if (arg === '--out' || arg === '--tokens' || arg === '--client') {
      const value = argv[index + 1];
      if (!value || value.startsWith('--')) {
        throw new Error(`Missing value for ${arg}`);
      }
      args[arg.slice(2)] = value;
      index += 1;
      continue;
    }

    throw new Error(`Unknown argument: ${arg}\nRun with --help for usage.`);
  }

  return args;
}

function isFile(filePath) {
  try {
    return fs.statSync(filePath).isFile();
  } catch {
    return false;
  }
}

function resolveClientPath(input) {
  const direct = path.resolve(process.cwd(), input);
  if (isFile(direct)) {
    return direct;
  }

  const inClients = path.isAbsolute(input) ? input : path.join(CLIENTS_DIR, input);
  if (isFile(inClients)) {
    return inClients;
  }

  const withJson = inClients.endsWith('.json') ? inClients : `${inClients}.json`;
  if (isFile(withJson)) {
    return withJson;
  }

  throw new Error(
    `Client override not found: ${input}\nLooked in:\n  ${direct}\n  ${inClients}\n  ${withJson}`,
  );
}

/* -------------------------------------------------------------------------- */
/* Data                                                                       */
/* -------------------------------------------------------------------------- */

function readJson(filePath) {
  let raw;
  try {
    raw = fs.readFileSync(filePath, 'utf8');
  } catch (error) {
    throw new Error(`Cannot read ${filePath}: ${error.message}`);
  }

  try {
    return JSON.parse(raw);
  } catch (error) {
    throw new Error(`Invalid JSON in ${filePath}: ${error.message}`);
  }
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function deepMerge(base, override) {
  if (override === undefined) {
    return base;
  }
  if (!isPlainObject(base) || !isPlainObject(override)) {
    return override;
  }

  const merged = { ...base };
  for (const [key, value] of Object.entries(override)) {
    merged[key] = key in merged ? deepMerge(merged[key], value) : value;
  }
  return merged;
}

function isIdentifier(value) {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(value);
}

function kebabCase(value) {
  return String(value)
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[_\s]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
}

function camelCase(value) {
  return String(value)
    .replace(/[-_\s]+(.)?/g, (_, character) => (character ? character.toUpperCase() : ''))
    .replace(/^[A-Z]/, (character) => character.toLowerCase());
}

function sentenceCase(value) {
  const words = String(value).split('-');
  return words
    .map((word, index) =>
      index === 0 ? word.charAt(0).toUpperCase() + word.slice(1) : word.toLowerCase(),
    )
    .join(' ');
}

function prefixFor(tokens) {
  const prefix = tokens?.brand?.cssPrefix ?? 'agency';
  if (!/^[a-z][a-z0-9-]*$/.test(prefix)) {
    throw new Error(
      `brand.cssPrefix must be a lowercase CSS identifier (got ${JSON.stringify(prefix)}).`,
    );
  }
  return prefix;
}

function tokenValue(entry, label) {
  if (isPlainObject(entry)) {
    if (typeof entry.value !== 'string' || entry.value.length === 0) {
      throw new Error(`${label} must have a non-empty string "value".`);
    }
    return entry.value;
  }

  if (typeof entry === 'string' && entry.length > 0) {
    return entry;
  }

  throw new Error(`${label} must be a string or an object with a string "value".`);
}

function requireKeys(tokens, group, expected) {
  const value = tokens[group];
  if (!isPlainObject(value)) {
    throw new Error(`tokens.${group} must be an object.`);
  }

  const actual = Object.keys(value);
  const missing = expected.filter((key) => !actual.includes(key));
  if (missing.length > 0) {
    throw new Error(`tokens.${group} is missing: ${missing.join(', ')}`);
  }
}

/**
 * Optional self-hosted font faces, keyed by font-family slug. Every source must
 * be a theme-relative woff2 file (`file:./assets/fonts/...`): no remote font
 * requests. fontDisplay defaults to swap so text never waits for a font.
 */
function fontFacesFor(tokens, slug) {
  if (tokens.fontFace === undefined) {
    return [];
  }
  if (!isPlainObject(tokens.fontFace)) {
    throw new Error('tokens.fontFace must be an object keyed by font-family slug.');
  }
  const faces = tokens.fontFace[slug];
  if (faces === undefined) {
    return [];
  }
  if (!Array.isArray(faces)) {
    throw new Error(`tokens.fontFace.${slug} must be an array.`);
  }
  return faces.map((face, index) => {
    const label = `tokens.fontFace.${slug}[${index}]`;
    if (!isPlainObject(face) || typeof face.fontFamily !== 'string' || face.fontFamily.trim() === '') {
      throw new Error(`${label} needs a fontFamily name.`);
    }
    const src = Array.isArray(face.src) ? face.src : [face.src];
    if (src.length === 0 || src.some((entry) => typeof entry !== 'string' || !/^file:\.\/assets\/fonts\/[a-z0-9-]+\/[a-z0-9.-]+\.woff2$/.test(entry))) {
      throw new Error(`${label}.src must be theme-relative woff2 files under file:./assets/fonts/<id>/.`);
    }
    const fontStyle = face.fontStyle ?? 'normal';
    if (!['normal', 'italic'].includes(fontStyle)) {
      throw new Error(`${label}.fontStyle must be normal or italic.`);
    }
    const fontWeight = String(face.fontWeight ?? '400');
    if (!/^\d{3}( \d{3,4})?$/.test(fontWeight)) {
      throw new Error(`${label}.fontWeight must be a weight or a variable range such as "100 900".`);
    }
    const fontDisplay = face.fontDisplay ?? 'swap';
    if (!['swap', 'fallback', 'optional'].includes(fontDisplay)) {
      throw new Error(`${label}.fontDisplay must be swap, fallback or optional.`);
    }
    return { fontFamily: face.fontFamily.trim(), fontStyle, fontWeight, fontDisplay, src };
  });
}

/**
 * One font family per self-hosted font in the theme registry (assets/fonts/fonts.json),
 * after body, display and mono. Merchants can then pair any display font with any
 * body font in Site Editor → Styles → Typography. A face whose file the token slugs
 * already declare is left out, so the same @font-face is never printed twice.
 * No registry file (a trimmed client repo) means no extra families.
 */
function fontCatalogue(registryPath, baseFamilies) {
  if (!isFile(registryPath)) {
    return [];
  }
  const registry = readJson(registryPath);
  if (!isPlainObject(registry) || !Array.isArray(registry.fonts)) {
    throw new Error(`${registryPath} must contain a fonts array.`);
  }
  const declared = new Set(
    baseFamilies.flatMap((family) => (family.fontFace ?? []).flatMap((face) => face.src)),
  );
  const seen = new Set(EXPECTED_FONT_FAMILY_SLUGS);
  return registry.fonts.map((font, index) => {
    const label = `fonts.json fonts[${index}]`;
    if (!isPlainObject(font) || typeof font.id !== 'string' || !/^[a-z0-9-]+$/.test(font.id)) {
      throw new Error(`${label} needs a lowercase id.`);
    }
    if (seen.has(font.id)) {
      throw new Error(`${label} id "${font.id}" clashes with another font family slug.`);
    }
    seen.add(font.id);
    if (typeof font.family !== 'string' || font.family.trim() === '' || /['";{}]/.test(font.family)) {
      throw new Error(`${label} needs a plain family name.`);
    }
    if (typeof font.file !== 'string' || !/^[a-z0-9-]+\/[a-z0-9.-]+\.woff2$/.test(font.file)) {
      throw new Error(`${label}.file must be a woff2 file such as inter/inter-variable.woff2.`);
    }
    if (typeof font.fallback !== 'string' || !/(sans-serif|serif|monospace)\s*$/.test(font.fallback)) {
      throw new Error(`${label}.fallback must end with a generic family.`);
    }
    const family = font.family.trim();
    const src = `file:./assets/fonts/${font.file}`;
    const entry = {
      slug: font.id,
      name: family,
      fontFamily: `'${family}', ${font.fallback.trim()}`,
    };
    if (!declared.has(src)) {
      const [face] = fontFacesFor(
        { fontFace: { [font.id]: [{ fontFamily: family, fontWeight: font.weight, fontStyle: font.style, src: [src] }] } },
        font.id,
      );
      entry.fontFace = [face];
      declared.add(src);
    }
    return entry;
  });
}

function validateTokens(tokens) {
  if (!isPlainObject(tokens)) {
    throw new Error('tokens.json must contain an object.');
  }
  if (!isPlainObject(tokens.brand) || typeof tokens.brand.name !== 'string') {
    throw new Error('tokens.brand.name must be a string.');
  }

  requireKeys(tokens, 'color', EXPECTED_COLOR_SLUGS);
  requireKeys(tokens, 'space', EXPECTED_SPACING_SLUGS);
  requireKeys(tokens, 'radius', ['sm', 'md', 'lg', 'pill']);
  requireKeys(tokens, 'font', EXPECTED_FONT_FAMILY_SLUGS);
  requireKeys(tokens, 'text', EXPECTED_FONT_SIZE_SLUGS);
  requireKeys(tokens, 'shadow', EXPECTED_SHADOW_SLUGS);
  requireKeys(tokens, 'transition', ['fast', 'base']);
  requireKeys(tokens, 'container', ['narrow', 'default', 'wide']);

  for (const group of GROUP_ORDER) {
    for (const [key, entry] of Object.entries(tokens[group])) {
      tokenValue(entry, `tokens.${group}.${key}`);
    }
  }
}

function buildFlatRows(tokens) {
  const prefix = prefixFor(tokens);
  const rows = [];

  for (const group of GROUP_ORDER) {
    for (const [key, entry] of Object.entries(tokens[group])) {
      rows.push({
        group,
        key,
        value: tokenValue(entry, `tokens.${group}.${key}`),
        cssVar: `--${prefix}-${group}-${kebabCase(key)}`,
      });
    }
  }

  return rows;
}

function buildAliasRows(tokens, rows) {
  const prefix = prefixFor(tokens);
  const byPath = new Map(rows.map((row) => [`${row.group}:${row.key}`, row]));
  const aliases = [];

  for (const alias of ALIASES) {
    const target = byPath.get(`${alias.group}:${alias.from}`);
    if (!target) {
      continue;
    }
    aliases.push({
      group: alias.group,
      key: alias.to,
      value: `var(${target.cssVar})`,
      cssVar: `--${prefix}-${alias.group}-${alias.to}`,
    });
  }

  return aliases;
}

/* -------------------------------------------------------------------------- */
/* Validation against the theme contract                                      */
/* -------------------------------------------------------------------------- */

function assertSlugs(label, actual, expected) {
  const matches =
    actual.length === expected.length &&
    actual.every((slug, index) => slug === expected[index]);

  if (!matches) {
    throw new Error(
      `${label} slugs do not match the theme contract.\n` +
        `  expected: ${expected.join(', ')}\n` +
        `  generated: ${actual.join(', ')}\n` +
        'Update tokens.json and wordpress/themes/agency-block-theme/theme.json together.',
    );
  }
}

function validateThemeFragment(fragment) {
  assertSlugs(
    'Palette',
    fragment.settings.color.palette.map((entry) => entry.slug),
    EXPECTED_COLOR_SLUGS,
  );
  assertSlugs(
    'Font size',
    fragment.settings.typography.fontSizes.map((entry) => entry.slug),
    EXPECTED_FONT_SIZE_SLUGS,
  );
  assertSlugs(
    'Font family',
    fragment.settings.typography.fontFamilies
      .slice(0, EXPECTED_FONT_FAMILY_SLUGS.length)
      .map((entry) => entry.slug),
    EXPECTED_FONT_FAMILY_SLUGS,
  );
  assertSlugs(
    'Spacing',
    fragment.settings.spacing.spacingSizes.map((entry) => entry.slug),
    EXPECTED_SPACING_SLUGS,
  );
  assertSlugs(
    'Shadow',
    fragment.settings.shadow.presets.map((entry) => entry.slug),
    EXPECTED_SHADOW_SLUGS,
  );
}

/* -------------------------------------------------------------------------- */
/* Output builders                                                            */
/* -------------------------------------------------------------------------- */

function headerLines(source, client) {
  const lines = [
    'Generated by @agency/design-tokens. Do not edit by hand.',
    `Source: ${source}${client ? ` + ${client}` : ''}`,
  ];
  return lines;
}

function buildCss(tokens, rows, aliases, source, client) {
  const lines = ['/*'];
  for (const line of headerLines(source, client)) {
    lines.push(` * ${line}`);
  }
  lines.push(' */', '', ':root {');

  for (const row of rows) {
    lines.push(`  ${row.cssVar}: ${row.value};`);
  }

  lines.push('}');

  if (aliases.length > 0) {
    lines.push('', '/* Short semantic aliases. Canonical WordPress slugs above stay authoritative. */', '', ':root {');
    for (const alias of aliases) {
      lines.push(`  ${alias.cssVar}: ${alias.value};`);
    }
    lines.push('}');
  }

  return `${lines.join('\n')}\n`;
}

function buildThemeFragment(tokens, source, client) {
  const palette = EXPECTED_COLOR_SLUGS.map((slug) => ({
    slug,
    name: sentenceCase(slug),
    color: tokenValue(tokens.color[slug], `tokens.color.${slug}`),
  }));

  const fontSizes = EXPECTED_FONT_SIZE_SLUGS.map((slug) => {
    const entry = tokens.text[slug];
    const size = {
      slug,
      name: entry.name ?? sentenceCase(slug),
      size: entry.value,
    };

    if (entry.fluid !== false && entry.min && entry.max) {
      size.fluid = { min: entry.min, max: entry.max };
    }

    return size;
  });

  const fontFamilies = EXPECTED_FONT_FAMILY_SLUGS.map((slug) => {
    const family = {
      slug,
      name: sentenceCase(slug),
      fontFamily: tokenValue(tokens.font[slug], `tokens.font.${slug}`),
    };
    const faces = fontFacesFor(tokens, slug);
    if (faces.length > 0) {
      family.fontFace = faces;
    }
    return family;
  });
  fontFamilies.push(...fontCatalogue(FONT_REGISTRY, fontFamilies));

  const spacingSizes = EXPECTED_SPACING_SLUGS.map((slug) => {
    const entry = tokens.space[slug];
    return {
      slug,
      name: entry.name ?? sentenceCase(slug),
      size: entry.value,
    };
  });

  const shadowPresets = EXPECTED_SHADOW_SLUGS.map((slug) => ({
    slug,
    name: SHADOW_NAMES[slug],
    shadow: tokenValue(tokens.shadow[slug], `tokens.shadow.${slug}`),
  }));

  const fragment = {
    $comment: `Generated by @agency/design-tokens from ${source}${client ? ` + ${client}` : ''}. Do not edit by hand.`,
    settings: {
      color: { palette },
      typography: { fontSizes, fontFamilies },
      spacing: { spacingSizes },
      shadow: { presets: shadowPresets },
      custom: {
        radius: tokens.radius,
        transition: tokens.transition,
        container: tokens.container,
      },
    },
  };

  validateThemeFragment(fragment);
  return fragment;
}

function buildReactTokens(tokens) {
  const result = {
    brand: {
      name: tokens.brand.name,
      ...(tokens.brand.tagline ? { tagline: tokens.brand.tagline } : {}),
      cssPrefix: prefixFor(tokens),
    },
  };

  for (const group of GROUP_ORDER) {
    const entries = {};
    for (const [key, entry] of Object.entries(tokens[group])) {
      entries[camelCase(key)] = tokenValue(entry, `tokens.${group}.${key}`);
    }
    result[group] = entries;
  }

  return result;
}

/**
 * Convert a simple CSS length to a React Native number at a 16px root size.
 * `clamp(...)` values resolve to their maximum (desktop) size.
 */
function lengthToNumber(value) {
  const input = String(value).trim();

  const clamped = input.match(/^clamp\((.*)\)$/i);
  if (clamped) {
    const parts = clamped[1].split(',').map((part) => part.trim());
    return lengthToNumber(parts[parts.length - 1]);
  }

  const rem = input.match(/^(-?\d*\.?\d+)rem$/i);
  if (rem) {
    return round(Number.parseFloat(rem[1]) * 16);
  }

  const px = input.match(/^(-?\d*\.?\d+)px$/i);
  if (px) {
    return round(Number.parseFloat(px[1]));
  }

  return null;
}

function round(value) {
  return Math.round(value * 100) / 100;
}

function nativeLength(entry, label) {
  const value = tokenValue(entry, label);
  return lengthToNumber(value) ?? value;
}

function buildNativeTokens(tokens) {
  const result = {
    brand: {
      name: tokens.brand.name,
      ...(tokens.brand.tagline ? { tagline: tokens.brand.tagline } : {}),
      cssPrefix: prefixFor(tokens),
    },
    color: {},
    space: {},
    radius: {},
    font: {},
    text: {},
    textFluid: {},
    shadow: {},
    transition: {},
    container: {},
  };

  for (const [key, entry] of Object.entries(tokens.color)) {
    result.color[camelCase(key)] = tokenValue(entry, `tokens.color.${key}`);
  }
  for (const [key, entry] of Object.entries(tokens.space)) {
    result.space[camelCase(key)] = nativeLength(entry, `tokens.space.${key}`);
  }
  for (const [key, entry] of Object.entries(tokens.radius)) {
    result.radius[camelCase(key)] = nativeLength(entry, `tokens.radius.${key}`);
  }
  for (const [key, entry] of Object.entries(tokens.font)) {
    result.font[camelCase(key)] = tokenValue(entry, `tokens.font.${key}`);
  }
  for (const [key, entry] of Object.entries(tokens.text)) {
    result.text[camelCase(key)] = nativeLength(entry, `tokens.text.${key}`);

    if (isPlainObject(entry) && entry.min && entry.max) {
      const min = lengthToNumber(entry.min);
      const max = lengthToNumber(entry.max);
      if (min !== null && max !== null) {
        result.textFluid[camelCase(key)] = { min, max };
      }
    }
  }
  for (const [key, entry] of Object.entries(tokens.shadow)) {
    result.shadow[camelCase(key)] = tokenValue(entry, `tokens.shadow.${key}`);
  }
  for (const [key, entry] of Object.entries(tokens.transition)) {
    result.transition[camelCase(key)] = tokenValue(entry, `tokens.transition.${key}`);
  }
  for (const [key, entry] of Object.entries(tokens.container)) {
    result.container[camelCase(key)] = nativeLength(entry, `tokens.container.${key}`);
  }

  return result;
}

function formatTsKey(key) {
  return isIdentifier(key) ? key : JSON.stringify(key);
}

function toTs(value, indent = 0) {
  const pad = '  '.repeat(indent);
  const childPad = '  '.repeat(indent + 1);

  if (Array.isArray(value)) {
    if (value.length === 0) {
      return '[]';
    }
    const items = value.map((item) => `${childPad}${toTs(item, indent + 1)},`);
    return `[\n${items.join('\n')}\n${pad}]`;
  }

  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value);
    if (entries.length === 0) {
      return '{}';
    }
    const members = entries.map(
      ([key, item]) => `${childPad}${formatTsKey(key)}: ${toTs(item, indent + 1)},`,
    );
    return `{\n${members.join('\n')}\n${pad}}`;
  }

  if (typeof value === 'string') {
    return JSON.stringify(value);
  }

  return String(value);
}

function buildCssVars(rows, aliases) {
  const cssVars = {};

  for (const row of [...rows, ...aliases]) {
    const name = camelCase(`${row.group}-${row.key}`);
    cssVars[name] = row.cssVar;
  }

  return cssVars;
}

function buildReact(tokens, rows, aliases, source, client) {
  const lines = [
    '/**',
    ...headerLines(source, client).map((line) => ` * ${line}`),
    ' */',
    '',
    `export const tokens = ${toTs(buildReactTokens(tokens))} as const;`,
    '',
    'export type Tokens = typeof tokens;',
    '',
    '/** CSS custom property names emitted by the generator. */',
    `export const cssVars = ${toTs(buildCssVars(rows, aliases))} as const;`,
    '',
    'export type CssVarName = keyof typeof cssVars;',
    '',
    'export function cssVar(name: CssVarName): string {',
    '  return `var(${cssVars[name]})`;',
    '}',
  ];

  return `${lines.join('\n')}\n`;
}

function buildNative(tokens, source, client) {
  const lines = [
    '/**',
    ' * React Native design tokens.',
    ' *',
    ...headerLines(source, client).map((line) => ` * ${line}`),
    ' *',
    ' * React Native has no rem unit. rem values are converted at a 16px base',
    ' * (0.875rem -> 14). clamp() sizes use their maximum/desktop value.',
    ' * Shadow strings are raw CSS and should be mapped to RN shadow props',
    ' * (shadowColor/shadowOffset/shadowOpacity/shadowRadius) if needed.',
    ' */',
    '',
    `export const tokens = ${toTs(buildNativeTokens(tokens))} as const;`,
    '',
    'export type Tokens = typeof tokens;',
  ];

  return `${lines.join('\n')}\n`;
}

function buildSchema() {
  const stringMap = (required) => ({
    type: 'object',
    required,
    additionalProperties: { type: 'string', minLength: 1 },
    properties: Object.fromEntries(required.map((key) => [key, { type: 'string', minLength: 1 }])),
  });

  const tokenMap = (required) => ({
    type: 'object',
    required,
    additionalProperties: { $ref: '#/$defs/tokenEntry' },
    properties: Object.fromEntries(
      required.map((key) => [key, { $ref: '#/$defs/tokenEntry' }]),
    ),
  });

  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: 'https://agency.example/schemas/design-tokens.schema.json',
    title: 'Agency design tokens',
    description:
      'Canonical semantic tokens for @agency/design-tokens. Client files may provide any subset of this object and are deep-merged over the canonical tokens.',
    type: 'object',
    required: ['brand', 'color', 'space', 'radius', 'font', 'text', 'shadow', 'transition', 'container'],
    additionalProperties: true,
    properties: {
      $schema: { type: 'string' },
      brand: {
        type: 'object',
        required: ['name'],
        additionalProperties: true,
        properties: {
          name: { type: 'string', minLength: 1 },
          cssPrefix: { type: 'string', pattern: '^[a-z][a-z0-9-]*$' },
          tagline: { type: 'string' },
        },
      },
      color: {
        type: 'object',
        required: EXPECTED_COLOR_SLUGS,
        additionalProperties: { type: 'string', minLength: 1 },
        properties: Object.fromEntries(
          EXPECTED_COLOR_SLUGS.map((key) => [
            key,
            {
              type: 'string',
              minLength: 1,
              description: key === 'primary-hover' ? 'Hover state for primary actions.' : undefined,
            },
          ]),
        ),
      },
      space: tokenMap(EXPECTED_SPACING_SLUGS),
      radius: stringMap(['sm', 'md', 'lg', 'pill']),
      font: stringMap(EXPECTED_FONT_FAMILY_SLUGS),
      fontFace: {
        type: 'object',
        description:
          'Optional self-hosted woff2 faces keyed by font-family slug (body, display, mono). Sources must be file:./assets/fonts/<id>/<file>.woff2.',
        additionalProperties: {
          type: 'array',
          items: {
            type: 'object',
            required: ['fontFamily', 'src'],
            properties: {
              fontFamily: { type: 'string', minLength: 1 },
              fontWeight: { type: 'string' },
              fontStyle: { enum: ['normal', 'italic'] },
              fontDisplay: { enum: ['swap', 'fallback', 'optional'] },
              src: { type: 'array', items: { type: 'string', pattern: '^file:\\./assets/fonts/' } },
            },
          },
        },
      },
      text: tokenMap(EXPECTED_FONT_SIZE_SLUGS),
      shadow: stringMap(EXPECTED_SHADOW_SLUGS),
      transition: stringMap(['fast', 'base']),
      container: stringMap(['narrow', 'default', 'wide']),
    },
    $defs: {
      tokenEntry: {
        type: 'object',
        required: ['value'],
        additionalProperties: true,
        properties: {
          name: { type: 'string', description: 'Human-readable name used in WordPress presets.' },
          value: { type: 'string', minLength: 1, description: 'CSS value.' },
          min: { type: 'string', minLength: 1, description: 'Fluid minimum CSS value.' },
          max: { type: 'string', minLength: 1, description: 'Fluid maximum CSS value.' },
          fluid: {
            type: 'boolean',
            description: 'Set false to omit the WordPress fluid object for this size.',
          },
        },
      },
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Main                                                                       */
/* -------------------------------------------------------------------------- */

function relativeLabel(filePath) {
  const relative = path.relative(packageRoot, filePath);
  return relative && !relative.startsWith('..') ? relative.split(path.sep).join('/') : filePath;
}

function writeFile(directory, name, contents) {
  fs.writeFileSync(path.join(directory, name), contents, 'utf8');
}

function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.help) {
    printHelp();
    return;
  }

  const tokensPath = path.resolve(process.cwd(), args.tokens);
  const outDir = path.resolve(process.cwd(), args.out);
  const clientPath = args.client ? resolveClientPath(args.client) : null;

  const canonical = readJson(tokensPath);
  const tokens = clientPath ? deepMerge(canonical, readJson(clientPath)) : canonical;
  validateTokens(tokens);

  const source = relativeLabel(tokensPath);
  const client = clientPath ? relativeLabel(clientPath) : null;

  const rows = buildFlatRows(tokens);
  const aliases = buildAliasRows(tokens, rows);
  const fragment = buildThemeFragment(tokens, source, client);

  fs.mkdirSync(outDir, { recursive: true });

  const outputs = [
    ['css-vars.css', buildCss(tokens, rows, aliases, source, client)],
    ['theme-json.tokens.json', `${JSON.stringify(fragment, null, 2)}\n`],
    ['react.ts', buildReact(tokens, rows, aliases, source, client)],
    ['native.ts', buildNative(tokens, source, client)],
    ['tokens.schema.json', `${JSON.stringify(buildSchema(), null, 2)}\n`],
  ];

  for (const [name, contents] of outputs) {
    writeFile(outDir, name, contents);
  }

  console.log(`Tokens:  ${source}`);
  console.log(`Client:  ${client ?? '(none)'}`);
  console.log(`Output:  ${outDir}`);
  console.log(`Wrote:   ${outputs.map(([name]) => name).join(', ')}`);
  console.log(
    `Emitted: ${rows.length} canonical variables + ${aliases.length} aliases; ` +
      `${EXPECTED_COLOR_SLUGS.length} palette, ${EXPECTED_FONT_SIZE_SLUGS.length} font sizes validated.`,
  );
}

try {
  main();
} catch (error) {
  console.error(`\n[design-tokens] ${error.message}\n`);
  process.exitCode = 1;
}
