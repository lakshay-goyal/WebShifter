// Colour maths and token-tree helpers for the design stage (PRD §13.5). All colour arithmetic goes through culori;
// skills never convert colours or compute contrast by reasoning.
import { parse, converter, formatHex, wcagContrast, displayable, toGamut, interpolateWithPremultipliedAlpha } from 'culori';

const toRgb = converter('rgb');
const toOklch = converter('oklch');

export class ColourError extends Error {}

/** WCAG thresholds the PRD uses (§13.5): body text, and large text / interface boundaries. */
export const CONTRAST = { body: 4.5, large: 3 };
/** Large text per blueprint §5 step 5: 24 px or more, or 19 px bold. */
export const isLargeText = (sizePx, weight) => sizePx >= 24 || (sizePx >= 19 && weight >= 700);

const MIX_SPACES = {
  srgb: 'rgb', 'srgb-linear': 'lrgb', lab: 'lab', oklab: 'oklab', xyz: 'xyz65', 'xyz-d65': 'xyz65', 'xyz-d50': 'xyz50',
  hsl: 'hsl', hwb: 'hwb', lch: 'lch', oklch: 'oklch', 'display-p3': 'p3', 'a98-rgb': 'a98', 'prophoto-rgb': 'prophoto', rec2020: 'rec2020',
};

/** Split on commas that are not inside parentheses. */
function splitTopLevel(text) {
  const parts = [];
  let depth = 0, start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    else if (ch === ',' && depth === 0) { parts.push(text.slice(start, i)); start = i + 1; }
  }
  parts.push(text.slice(start));
  return parts.map((p) => p.trim());
}

/** color-mix() is not parsed by culori 4, so the function is unpacked here and the interpolation itself is culori's. */
function parseColorMix(text) {
  const inner = /^color-mix\(([\s\S]*)\)$/i.exec(text)?.[1];
  const parts = inner ? splitTopLevel(inner) : [];
  if (parts.length !== 3) throw new ColourError(`Cannot read color-mix(): expected "color-mix(in <space>, <colour> [%], <colour> [%])".`);
  const space = /^in\s+([a-z0-9-]+)/i.exec(parts[0])?.[1]?.toLowerCase();
  const mode = MIX_SPACES[space];
  if (!mode) throw new ColourError(`Unsupported color-mix() interpolation space "${space ?? parts[0]}".`);
  const side = (part) => {
    const m = /^([\s\S]*?)\s+([0-9.]+)%$/.exec(part) || /^([0-9.]+)%\s+([\s\S]+)$/.exec(part);
    if (!m) return { colour: parseAny(part), pct: null };
    const [colourText, pct] = /^[0-9.]+$/.test(m[1]) ? [m[2], Number(m[1])] : [m[1], Number(m[2])];
    return { colour: parseAny(colourText), pct };
  };
  const a = side(parts[1]), b = side(parts[2]);
  let p1 = a.pct, p2 = b.pct;
  if (p1 === null && p2 === null) { p1 = 50; p2 = 50; } else if (p1 === null) p1 = 100 - p2; else if (p2 === null) p2 = 100 - p1;
  const sum = p1 + p2;
  if (!(sum > 0) || p1 < 0 || p2 < 0) throw new ColourError('color-mix() percentages must be positive.');
  const mixed = interpolateWithPremultipliedAlpha([a.colour, b.colour], mode)(p2 / sum);
  if (sum < 100) mixed.alpha = (mixed.alpha ?? 1) * (sum / 100);
  return mixed;
}

function parseAny(raw) {
  const text = String(raw ?? '').trim().replace(/;$/, '').trim();
  if (!text) throw new ColourError('No colour given.');
  if (/var\(/i.test(text)) throw new ColourError(`"${text}" contains a CSS variable. Use the computed value from the snapshot, or the variable's own value.`);
  if (/^currentcolor$/i.test(text) || /gradient\(/i.test(text)) throw new ColourError(`"${text}" is not a single static colour.`);
  if (/^color-mix\(/i.test(text)) return parseColorMix(text);
  // Dawn-family custom properties hold bare RGB triplets: "30, 58, 138" (PRD §13.3).
  const triplet = /^(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})$/.exec(text);
  const colour = parse(triplet ? `rgb(${triplet[1]}, ${triplet[2]}, ${triplet[3]})` : text);
  if (!colour) throw new ColourError(`"${text}" is not a CSS colour this toolkit can read.`);
  return colour;
}

const round3 = (n) => Math.round(n * 1000) / 1000;
const channel = (v) => Math.min(255, Math.max(0, Math.round(v * 255)));

/**
 * Convert any CSS colour to an opaque sRGB hex.
 * @param {string} input CSS colour: hex, rgb(), hsl(), hwb(), lab(), lch(), oklab(), oklch(), color(), color-mix(), named, or a bare "r, g, b" triplet
 * @param {{on?:string}} [opts] background to flatten a translucent colour against (required when alpha < 1)
 * @returns {{input:string, hex:string, rgb:number[], components:number[], alpha:number, flattened_on:string|null, source_space:string, notes:string[]}}
 */
export function convertColour(input, { on } = {}) {
  const colour = parseAny(input);
  const notes = [];
  let rgb = toRgb(colour);
  if (!displayable(rgb)) {
    rgb = toRgb(toGamut('rgb', 'oklch')(colour));
    notes.push('outside the sRGB gamut; mapped to the nearest sRGB colour by reducing chroma');
  }
  const alpha = colour.alpha ?? 1;
  let flattenedOn = null;
  if (alpha < 1) {
    if (!on) throw new ColourError(`"${String(input).trim()}" is translucent (alpha ${round3(alpha)}). Give the background it sits on with --on <colour> so it can be flattened.`);
    const bg = convertColour(on);
    flattenedOn = bg.hex;
    const [br, bgG, bb] = bg.rgb.map((v) => v / 255);
    rgb = { mode: 'rgb', r: rgb.r * alpha + br * (1 - alpha), g: rgb.g * alpha + bgG * (1 - alpha), b: rgb.b * alpha + bb * (1 - alpha) };
    notes.push(`alpha ${round3(alpha)} flattened against ${bg.hex}`);
  }
  const out = [channel(rgb.r), channel(rgb.g), channel(rgb.b)];
  const hex = formatHex({ mode: 'rgb', r: out[0] / 255, g: out[1] / 255, b: out[2] / 255 }).toLowerCase();
  return { input: String(input).trim(), hex, rgb: out, components: out.map((v) => round3(v / 255)), alpha: round3(alpha), flattened_on: flattenedOn, source_space: colour.mode, notes };
}

/** Exact WCAG 2 contrast ratio between two opaque hex colours. */
export const ratioOf = (fgHex, bgHex) => wcagContrast(fgHex, bgHex);
/** Ratio as shown and recorded: two decimals, rounded down so a failing pair never reads as passing. */
export const shownRatio = (ratio) => Math.floor(ratio * 100 + 1e-9) / 100;

/**
 * Contrast of a foreground on a background. A translucent foreground is flattened against the background first.
 * @returns {{foreground:string, background:string, ratio:number, exact:number, passes:{body_text_4_5:boolean, large_text_or_boundary_3:boolean}, notes:string[]}}
 */
export function contrast(fg, bg) {
  const background = convertColour(bg);
  const foreground = convertColour(fg, { on: background.hex });
  const exact = ratioOf(foreground.hex, background.hex);
  return {
    foreground: foreground.hex, background: background.hex, ratio: shownRatio(exact), exact,
    passes: { body_text_4_5: exact >= CONTRAST.body, large_text_or_boundary_3: exact >= CONTRAST.large },
    notes: [...foreground.notes, ...background.notes],
  };
}

/**
 * Nearest passing colour: step the OKLCH lightness of `which` towards black and towards white in 1% steps and
 * keep the direction that reaches `min` with the smaller change (PRD §13.5 "small steps until they pass").
 * @param {string} fg @param {string} bg @param {{min?:number, which?:'text'|'background'}} [opts]
 * @returns {{changed:boolean, which:string, original:string, adjusted:string, original_ratio:number, adjusted_ratio:number, direction:string|null, steps:number}}
 */
export function adjustForContrast(fg, bg, { min = CONTRAST.body, which = 'text' } = {}) {
  const background = convertColour(bg).hex;
  const foreground = convertColour(fg, { on: background }).hex;
  const moving = which === 'background' ? background : foreground;
  const fixed = which === 'background' ? foreground : background;
  const originalRatio = ratioOf(foreground, background);
  const base = { which, original: moving, original_ratio: shownRatio(originalRatio) };
  if (originalRatio >= min) return { ...base, changed: false, adjusted: moving, adjusted_ratio: shownRatio(originalRatio), direction: null, steps: 0 };
  const start = toOklch(moving);
  const tryDirection = (sign) => {
    for (let step = 1; step <= 100; step++) {
      const l = start.l + sign * step * 0.01;
      if (l < 0 || l > 1) break;
      const hex = formatHex(toRgb(toGamut('rgb', 'oklch')({ ...start, l }))).toLowerCase();
      const r = ratioOf(hex, fixed);
      if (r >= min) return { hex, ratio: r, steps: step };
    }
    const end = sign < 0 ? '#000000' : '#ffffff';
    const r = ratioOf(end, fixed);
    return r >= min ? { hex: end, ratio: r, steps: 101 } : null;
  };
  const darker = tryDirection(-1), lighter = tryDirection(1);
  const best = !darker ? lighter : !lighter ? darker : (lighter.steps < darker.steps ? lighter : darker);
  if (!best) return { ...base, changed: false, adjusted: moving, adjusted_ratio: shownRatio(originalRatio), direction: null, steps: 0, impossible: true };
  return { ...base, changed: true, adjusted: best.hex, adjusted_ratio: shownRatio(best.ratio), direction: best === darker ? 'darker' : 'lighter', steps: best.steps };
}

// ---------------------------------------------------------------------------------------------------------------
// Token trees (Design Tokens format: a token is a node with `$value`)

export const EXT = 'dev.emailkit';
export const traceOf = (token) => token?.$extensions?.[EXT] ?? {};
export const isToken = (node) => node !== null && typeof node === 'object' && !Array.isArray(node) && '$value' in node;

/** Visit every token: cb(dotPath, token). */
export function walkTokens(tree, cb, prefix = '') {
  if (tree === null || typeof tree !== 'object' || Array.isArray(tree)) return;
  if (isToken(tree)) { cb(prefix, tree); return; }
  for (const [key, value] of Object.entries(tree)) {
    if (key.startsWith('$')) continue;
    walkTokens(value, cb, prefix ? `${prefix}.${key}` : key);
  }
}

/** Resolve a dot path ("color.action.primary") to a token, or null. */
export function getToken(tree, dotPath) {
  let node = tree;
  for (const key of String(dotPath).split('.')) {
    if (node === null || typeof node !== 'object' || key.startsWith('$')) return null;
    node = node[key];
  }
  return isToken(node) ? node : null;
}

export const pointerOf = (dotPath) => `/${String(dotPath).split('.').join('/')}`;

// ---------------------------------------------------------------------------------------------------------------
// Fonts

/** A stack must end in one of these (FR-14). */
export const GENERIC_FAMILIES = ['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy'];
/** Fonts counted as "system fonts" by TOK-04: the faces used in skills/design-system-extractor/references/font-fallbacks.md. */
export const SYSTEM_FONTS = [
  'Arial', 'Helvetica', 'Helvetica Neue', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Segoe UI', 'Roboto', 'Georgia', 'Times New Roman', 'Times',
  'Palatino', 'Palatino Linotype', 'Book Antiqua', 'Cambria', 'Garamond', 'Baskerville', 'Courier New', 'Courier', 'Consolas', 'Menlo', 'Monaco',
  'Lucida Console', 'Lucida Grande', 'Lucida Sans Unicode', 'Gill Sans', 'Gill Sans MT', 'Century Gothic', 'Futura', 'Avenir', 'Avenir Next',
  'Optima', 'Candara', 'Calibri', 'Rockwell', 'Roboto Slab', 'Roboto Mono', 'Noto Sans', 'Noto Serif', 'Droid Sans', 'Droid Serif', 'Arial Black',
  'Impact', 'Franklin Gothic Medium', 'American Typewriter', 'Andale Mono', 'Charter', 'Iowan Old Style', 'Didot', 'Bodoni MT',
];
const SYSTEM_SET = new Set(SYSTEM_FONTS.map((f) => f.toLowerCase()));
const cleanFamily = (f) => String(f).trim().replace(/^["']|["']$/g, '').toLowerCase();
export const isGenericFamily = (f) => GENERIC_FAMILIES.includes(cleanFamily(f));
export const isSystemFont = (f) => SYSTEM_SET.has(cleanFamily(f));

// ---------------------------------------------------------------------------------------------------------------
// Contrast pairs the email tokens must satisfy

/**
 * @param {object} t parsed email.tokens.json (schema-valid)
 * @returns {{text:string, background:string, min:number, recorded:boolean, label:string}[]}
 *   recorded: the text token must carry a `contrast` record for this pair (FR-15); otherwise the pair is computed only.
 */
export function contrastPairs(t) {
  const px = (path) => getToken(t, path)?.$value?.value ?? 0;
  const weight = (path) => getToken(t, path)?.$value ?? 400;
  const headingMin = isLargeText(px('size.h3'), weight('weight.heading')) ? CONTRAST.large : CONTRAST.body;
  const buttonMin = isLargeText(px('size.body'), weight('weight.button')) ? CONTRAST.large : CONTRAST.body;
  const pairs = [];
  for (const scope of ['color', 'color.dark']) {
    const dark = scope === 'color.dark' ? ' (dark palette)' : '';
    const add = (text, background, min, recorded, label) => pairs.push({ text: `${scope}.${text}`, background: `${scope}.${background}`, min, recorded, label: label + dark });
    add('text.body', 'surface.content', CONTRAST.body, true, 'body text on content surface');
    add('text.heading', 'surface.content', headingMin, true, 'heading on content surface');
    add('text.muted', 'surface.content', CONTRAST.body, true, 'muted text on content surface');
    add('text.link', 'surface.content', CONTRAST.body, true, 'link on content surface');
    add('text.footer', 'surface.footer', CONTRAST.body, true, 'footer text on footer surface');
    add('action.primary.text', 'action.primary.fill', buttonMin, true, 'button text on button fill');
    if (!dark) add('action.secondary.text', 'surface.content', buttonMin, true, 'secondary button text on content surface');
  }
  return pairs;
}

/** Pairs the theme can produce that carry no record of their own; reported as warnings when they fall short. */
export function advisoryPairs() {
  const out = [];
  for (const scope of ['color', 'color.dark']) {
    const dark = scope === 'color.dark' ? ' (dark palette)' : '';
    out.push({ text: `${scope}.text.body`, background: `${scope}.surface.footer`, min: CONTRAST.body, label: `body text on the footer/band surface${dark}` });
    out.push({ text: `${scope}.text.heading`, background: `${scope}.surface.footer`, min: CONTRAST.body, label: `heading on the footer/band surface${dark}` });
    out.push({ text: `${scope}.action.primary.fill`, background: `${scope}.surface.content`, min: CONTRAST.large, label: `button boundary: fill against content surface${dark}` });
  }
  out.push({ text: 'color.action.secondary.border', background: 'color.surface.content', min: CONTRAST.large, label: 'button boundary: secondary border against content surface' });
  return out;
}
