// Semantic rules for `validate tokens` / `tokens check` (blueprint §3.3 validation checklist; PRD §13.5, FR-11…FR-16).
// Pure: reads files, writes nothing.
//
// | ID     | Severity | Rule                                                                                                   |
// |--------|----------|--------------------------------------------------------------------------------------------------------|
// | TOK-01 | critical | Email token values are static: no CSS variables, aliases, functions, gradients or relative units       |
// | TOK-02 | critical | Derivation limits: body size 14–18 px, radius ≤ 24 px, spacing on the 4 px grid                        |
// | TOK-03 | warning  | Type scale is ordered (h1 ≥ h2 ≥ h3 ≥ body ≥ small); content width is 600 px                           |
// | TOK-04 | critical | Font stack ends in a generic family, contains a system font, and has no duplicate family               |
// | TOK-05 | critical | `derived_from` resolves to a token in brand.tokens.json when not null (null = default: warning if not) |
// | TOK-06 | critical | Every required text/background pair has a contrast record that names the right background, matches the |
// |        |          | re-computed ratio, and meets its threshold (4.5:1; 3:1 for large text) — light and dark palettes       |
// | TOK-07 | warning  | Unrecorded pairs the theme can produce (text on the footer/band surface, button boundary 3:1)          |
// | TOK-08 | critical | Logo token points at an existing raster file (PNG, JPEG, GIF) with explicit dimensions                 |
// | TOK-09 | info     | Tokens with `default` or `low` confidence, listed for operator confirmation                            |
// | TOK-10 | critical | The theme generated from the tokens compiles in a minimal template (warning: theme.mjml on disk stale) |
// | TOK-11 | warning  | A contrast adjustment (`original` recorded) names the ratio before and after in `transform`            |
// | TOK-20 | warning  | Brand token `high` confidence needs a corroborating signal or a supplied source; `default` ⇔ `default` |
// | TOK-21 | warning  | Brand colour `hex` agrees with its `components`                                                        |
import fs from 'node:fs';
import path from 'node:path';
import { finding } from '../findings.mjs';
import { renderTheme } from '../theme.mjs';
import { compileMjml } from '../mjml.mjs';
import { imageFileInfo, RASTER_FORMATS } from '../tokens-image.mjs';
import { walkTokens, getToken, traceOf, pointerOf, ratioOf, contrastPairs, advisoryPairs, isGenericFamily, isSystemFont, CONTRAST } from '../tokens.mjs';

const OWNER = 'design-system-extractor';
export const EMAIL_TOKENS = 'design/email.tokens.json';
export const BRAND_TOKENS = 'design/brand.tokens.json';
const THEME = 'design/theme.mjml';
const HEX = /^#[0-9a-f]{6}$/;
const NON_STATIC = /var\(|calc\(|clamp\(|min\(|max\(|gradient\(|color-mix\(|oklch\(|oklab\(|lab\(|lch\(|hsl\(|rgba?\(|\{[^{}]+\}|\d(rem|em|vw|vh)\b|\d%/i;
const RATIO_TOLERANCE = 0.011;

/** Compile the generated theme inside a minimal template, in memory (no include, nothing written). */
export async function compileThemeInMemory(themeMjml, existingFile) {
  const head = /<mj-head>([\s\S]*)<\/mj-head>/.exec(themeMjml)?.[1];
  if (head === undefined) return { ok: false, errors: [{ line: null, tag: null, message: 'Generated theme has no <mj-head> block.' }] };
  const source = `<mjml lang="en"><mj-head><mj-title>Theme check</mj-title>${head}</mj-head><mj-body>
<mj-section mj-class="section-header"><mj-column><mj-text mj-class="h1"><h1>Heading</h1></mj-text></mj-column></mj-section>
<mj-section mj-class="section"><mj-column><mj-text mj-class="text">Body <a class="ek-link" href="https://example.test/">link</a></mj-text>
<mj-text mj-class="small">Small</mj-text><mj-button mj-class="btn-primary" href="https://example.test/">Primary</mj-button>
<mj-button mj-class="btn-secondary" href="https://example.test/">Secondary</mj-button><mj-divider mj-class="divider" /></mj-column></mj-section>
<mj-section mj-class="section-footer"><mj-column><mj-text mj-class="footer-text">Footer</mj-text></mj-column></mj-section>
</mj-body></mjml>`;
  // mjml requires `filePath` to exist even when nothing is included; any existing file will do.
  return compileMjml(source, { filePath: existingFile });
}

function emailRules({ root, email, brand, brandPresent }) {
  const out = [];
  const add = (check, severity, dotPath, message, recommended_fix) => out.push(finding({
    check, severity, area: 'tokens', artifact: EMAIL_TOKENS, location: dotPath ? pointerOf(dotPath) : '', message, recommended_fix, owner_skill: OWNER,
  }));
  const token = (p) => getToken(email, p);
  const num = (p) => token(p)?.$value?.value;

  // TOK-01 static values · TOK-05 derivation trace · TOK-09 confidence · TOK-11 adjustments
  const needConfirmation = [];
  let brandMissingReported = false;
  walkTokens(email, (dotPath, t) => {
    const trace = traceOf(t);
    const values = Array.isArray(t.$value) ? t.$value : [t.$value];
    for (const v of values) {
      if (typeof v === 'string' && dotPath !== 'logo.src' && dotPath !== 'logo.file' && dotPath !== 'logo.alt' && NON_STATIC.test(v)) {
        add('TOK-01', 'critical', dotPath, `Value "${v}" is not static. Email tokens hold only hex colours, px sizes and plain font names.`, 'Resolve it to a static value (node kit/cli.mjs tokens convert for colours; px from the desktop snapshot for sizes).');
      }
    }
    if (t.$type === 'color' && !HEX.test(String(t.$value))) add('TOK-01', 'critical', dotPath, `Colour "${t.$value}" is not a lowercase 6-digit hex value.`, 'node kit/cli.mjs tokens convert "<css colour>"');
    if (typeof trace.transform !== 'string' || !trace.transform.trim() || !('derived_from' in trace)) {
      add('TOK-05', 'critical', dotPath, 'Token has no derived_from / transform record.', 'Record the brand token path (or null for a default) and what was done to it.');
    } else if (trace.derived_from === null) {
      if (trace.confidence !== 'default') add('TOK-05', 'warning', dotPath, `derived_from is null but confidence is "${trace.confidence}". A token that comes from no brand token is a default.`, 'Point derived_from at the brand token it came from, or set confidence to "default".');
    } else if (!brandPresent) {
      if (!brandMissingReported) { brandMissingReported = true; add('TOK-05', 'critical', '', `${BRAND_TOKENS} is missing or invalid, so derived_from paths cannot be resolved.`, 'Write brand.tokens.json before email.tokens.json.'); }
    } else if (!getToken(brand, trace.derived_from)) {
      add('TOK-05', 'critical', dotPath, `derived_from "${trace.derived_from}" is not a token in ${BRAND_TOKENS}.`, 'Use the dot path of an existing brand token, add that brand token, or use null with confidence "default".');
    }
    if (trace.confidence === 'default' || trace.confidence === 'low') needConfirmation.push(`${dotPath} (${trace.confidence})`);
    if (trace.original !== undefined && !/\d/.test(String(trace.transform ?? ''))) {
      add('TOK-11', 'warning', dotPath, 'An adjusted value records `original` but its transform does not state the ratios before and after.', 'Copy both ratios from the output of node kit/cli.mjs tokens contrast into transform.');
    }
  });
  if (needConfirmation.length) {
    add('TOK-09', 'info', '', `${needConfirmation.length} token(s) have default or low confidence and need operator confirmation: ${needConfirmation.slice(0, 12).join(', ')}${needConfirmation.length > 12 ? ', …' : ''}`, '');
  }

  // TOK-02 derivation limits · TOK-03 scale
  const body = num('size.body');
  if (typeof body === 'number' && (body < 14 || body > 18)) add('TOK-02', 'critical', 'size.body', `Body size ${body}px is outside 14–18 px.`, 'Clamp the body size to 14–18 px (16 px is the mobile minimum).');
  for (const p of ['radius.button', 'radius.card', 'radius.image']) {
    if (num(p) > 24) add('TOK-02', 'critical', p, `Radius ${num(p)}px exceeds the 24 px cap.`, 'Cap the radius at 24 px and note the original in transform.');
  }
  for (const p of ['space.xs', 'space.sm', 'space.md', 'space.lg', 'space.xl']) {
    if (typeof num(p) === 'number' && num(p) % 4 !== 0) add('TOK-02', 'critical', p, `Spacing ${num(p)}px is not on the 4 px grid.`, 'Snap the value to a multiple of 4 px.');
  }
  const scale = ['size.h1', 'size.h2', 'size.h3', 'size.body', 'size.small'].map((p) => [p, num(p)]);
  for (let i = 1; i < scale.length; i++) {
    if (scale[i][1] > scale[i - 1][1]) add('TOK-03', 'warning', scale[i][0], `${scale[i][0]} (${scale[i][1]}px) is larger than ${scale[i - 1][0]} (${scale[i - 1][1]}px).`, 'Check the type scale order.');
  }
  if (num('layout.contentWidth') !== 600) add('TOK-03', 'warning', 'layout.contentWidth', `Content width is ${num('layout.contentWidth')}px; the derivation rule is 600 px.`, 'Use 600 px unless the operator asked otherwise.');

  // TOK-04 font stacks
  for (const p of ['font.heading', 'font.body']) {
    const stack = token(p)?.$value;
    if (!Array.isArray(stack)) continue;
    if (!isGenericFamily(stack[stack.length - 1])) add('TOK-04', 'critical', p, `Font stack ends in "${stack[stack.length - 1]}", not a generic family (serif, sans-serif, monospace).`, 'Append the generic family from references/font-fallbacks.md.');
    if (!stack.slice(0, -1).some(isSystemFont)) add('TOK-04', 'critical', p, 'Font stack contains no system font between the brand font and the generic family.', 'Add the system fonts for this classification from references/font-fallbacks.md.');
    const seen = new Set();
    for (const f of stack) { const k = String(f).toLowerCase(); if (seen.has(k)) add('TOK-04', 'warning', p, `Font "${f}" appears twice in the stack.`, 'Remove the duplicate.'); seen.add(k); }
    if (stack.slice(0, -1).some(isGenericFamily)) add('TOK-04', 'warning', p, 'A generic family appears before the end of the stack; fonts after it are never used.', 'Move the generic family to the end.');
  }

  // TOK-06 recorded contrast pairs
  for (const pair of contrastPairs(email)) {
    const text = token(pair.text), bg = token(pair.background);
    if (!text || !bg || !HEX.test(String(text.$value)) || !HEX.test(String(bg.$value))) continue; // schema or TOK-01 reports it
    const exact = ratioOf(text.$value, bg.$value);
    const rec = traceOf(text).contrast;
    const fixCmd = `node kit/cli.mjs tokens contrast ${text.$value} ${bg.$value}`;
    if (exact < pair.min) {
      add('TOK-06', 'critical', pair.text, `${pair.label}: ${text.$value} on ${bg.$value} is ${exact.toFixed(2)}:1, below the required ${pair.min}:1.`, `${fixCmd} --min ${pair.min}   (prints the nearest passing colour; record the original value and both ratios)`);
    }
    if (!rec) {
      add('TOK-06', 'critical', pair.text, `${pair.label}: no contrast record. Every text/background pair stores its ratio.`, `Run ${fixCmd} and record { against: "${pair.background}", ratio, required: ${pair.min} }.`);
      continue;
    }
    if (rec.against !== pair.background) add('TOK-06', 'critical', pair.text, `Contrast is recorded against "${rec.against}" but this text is used on "${pair.background}".`, `Record the ratio against ${pair.background}: ${fixCmd}`);
    else if (Math.abs(rec.ratio - exact) > RATIO_TOLERANCE) add('TOK-06', 'critical', pair.text, `Recorded ratio ${rec.ratio} does not match the computed ratio ${exact.toFixed(2)} for ${text.$value} on ${bg.$value}.`, `Record the ratio printed by: ${fixCmd}`);
    if (rec.required < pair.min) add('TOK-06', 'critical', pair.text, `Recorded threshold ${rec.required}:1 is lower than the ${pair.min}:1 this pair requires.`, `Set required to ${pair.min}.`);
  }
  // TOK-07 unrecorded pairs
  for (const pair of advisoryPairs()) {
    const a = token(pair.text), b = token(pair.background);
    if (!a || !b || !HEX.test(String(a.$value)) || !HEX.test(String(b.$value))) continue;
    const exact = ratioOf(a.$value, b.$value);
    if (exact < pair.min) add('TOK-07', 'warning', pair.text, `${pair.label}: ${a.$value} against ${b.$value} is ${exact.toFixed(2)}:1 (guide ${pair.min}:1).`, 'Check this combination in the preview; adjust if the element is hard to see.');
  }
  // Any other recorded contrast must at least be truthful.
  walkTokens(email, (dotPath, t) => {
    const rec = traceOf(t).contrast;
    if (!rec || contrastPairs(email).some((p) => p.text === dotPath)) return;
    const bg = token(rec.against);
    if (!bg) { add('TOK-06', 'critical', dotPath, `Contrast is recorded against "${rec.against}", which is not an email token.`, 'Use the dot path of the background colour token.'); return; }
    const exact = ratioOf(t.$value, bg.$value);
    if (Math.abs(rec.ratio - exact) > RATIO_TOLERANCE || exact < rec.required) add('TOK-06', 'critical', dotPath, `Recorded contrast (${rec.ratio}, required ${rec.required}) does not hold: computed ${exact.toFixed(2)}:1.`, `node kit/cli.mjs tokens contrast ${t.$value} ${bg.$value}`);
  });

  // TOK-08 logo
  const file = token('logo.file')?.$value ?? '';
  const src = token('logo.src')?.$value ?? '';
  const displayW = num('logo.width'), displayH = num('logo.height');
  if (!file) {
    if (src) add('TOK-08', 'critical', 'logo.file', 'logo.src is set but logo.file is empty: the logo must be a saved file captured from the site or supplied by the operator.', 'Save the logo under site/assets/ or assets/ and point logo.file at it.');
    else add('TOK-08', 'info', 'logo.file', 'No logo: templates will show the business name as a text wordmark.', '');
  } else {
    const abs = path.resolve(root, file);
    if (!abs.startsWith(path.resolve(root) + path.sep) || !fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
      add('TOK-08', 'critical', 'logo.file', `Logo file "${file}" does not exist in the store directory.`, 'Point logo.file at a saved logo candidate (site/assets/…) or a supplied file copied under assets/.');
    } else {
      const info = imageFileInfo(abs);
      if (!RASTER_FORMATS.includes(info.format)) {
        add('TOK-08', 'critical', 'logo.file', `Logo file "${file}" is ${info.format ? info.format.toUpperCase() : 'not a recognised image'}; email needs a raster PNG, JPEG or GIF.`, info.format === 'svg' ? `node kit/cli.mjs tokens rasterize --store <store_id> ${file} --width <display px>   (then set logo.file to the PNG and logo.needsHosting to true)` : 'Supply a PNG logo.');
      } else {
        if (!(displayW > 0) || !(displayH > 0)) add('TOK-08', 'critical', 'logo.width', 'Logo display width and height must both be greater than 0.', `The file is ${info.width}×${info.height} px; use half of each for a 2× image.`);
        else {
          if (info.width < displayW * 2) add('TOK-08', 'warning', 'logo.width', `Logo file is ${info.width}px wide for a ${displayW}px display width; 2× (${displayW * 2}px) is the target.`, 'Reduce the display width or supply a larger file.');
          const fileRatio = info.width / info.height, tokenRatio = displayW / displayH;
          if (Math.abs(fileRatio - tokenRatio) / fileRatio > 0.05) add('TOK-08', 'warning', 'logo.height', `Logo display size ${displayW}×${displayH} does not match the file's proportions (${info.width}×${info.height}).`, 'Derive height from the file: height = width × file height ÷ file width.');
        }
        if (displayW > num('layout.contentWidth')) add('TOK-08', 'warning', 'logo.width', 'Logo display width exceeds the content width.', 'Reduce the display width.');
      }
    }
    const needsHosting = token('logo.needsHosting')?.$value;
    if (!src && needsHosting === false) add('TOK-08', 'warning', 'logo.needsHosting', 'logo.src is empty but needsHosting is false.', 'Set needsHosting to true until the logo has an HTTPS URL.');
  }
  return out;
}

function brandRules({ brand }) {
  const out = [];
  const add = (check, dotPath, message, recommended_fix) => out.push(finding({ check, severity: 'warning', area: 'tokens', artifact: BRAND_TOKENS, location: pointerOf(dotPath), message, recommended_fix, owner_skill: OWNER }));
  walkTokens(brand, (dotPath, t) => {
    const x = traceOf(t);
    if (x.confidence === 'high' && x.source !== 'supplied' && !(Array.isArray(x.corroborated_by) && x.corroborated_by.length)) {
      add('TOK-20', dotPath, 'Confidence is "high" but no corroborating signal is recorded (corroborated_by) and the value was not supplied.', 'List the second signal in corroborated_by, or lower the confidence to "medium".');
    }
    if ((x.source === 'default') !== (x.confidence === 'default')) add('TOK-20', dotPath, `source "${x.source}" and confidence "${x.confidence}" disagree: a default has both set to "default".`, 'Set both to "default", or record the real source.');
    const v = t.$value;
    if (v && typeof v === 'object' && typeof v.hex === 'string' && Array.isArray(v.components) && v.colorSpace === 'srgb' && v.components.length >= 3) {
      const hex = `#${v.components.slice(0, 3).map((c) => Math.min(255, Math.max(0, Math.round(c * 255))).toString(16).padStart(2, '0')).join('')}`;
      const delta = [0, 1, 2].map((i) => Math.abs(parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) - parseInt(v.hex.slice(1 + i * 2, 3 + i * 2), 16)));
      if (!/^#[0-9a-fA-F]{6}$/.test(v.hex) || delta.some((d) => d > 1)) add('TOK-21', dotPath, `hex ${v.hex} does not match components [${v.components.join(', ')}].`, 'Copy both from the output of node kit/cli.mjs tokens convert.');
    }
  });
  return out;
}

export async function check({ root, files, load, schemaInvalid }) {
  const out = [];
  const brandOk = files.includes(BRAND_TOKENS) && !schemaInvalid.has(BRAND_TOKENS);
  const brand = brandOk ? load(BRAND_TOKENS) : null;
  if (brand) out.push(...brandRules({ brand }));
  if (!files.includes(EMAIL_TOKENS) || schemaInvalid.has(EMAIL_TOKENS)) return out;
  const email = load(EMAIL_TOKENS);
  if (!email) return out;
  out.push(...emailRules({ root, email, brand, brandPresent: Boolean(brand) }));

  // TOK-10 theme
  let theme = null;
  try { theme = renderTheme(email); } catch (err) {
    out.push(finding({ check: 'TOK-10', severity: 'critical', area: 'tokens', artifact: EMAIL_TOKENS, message: `The theme could not be generated from these tokens: ${err.message}`, recommended_fix: 'Fix the token values named above.', owner_skill: OWNER }));
  }
  if (theme !== null) {
    const res = await compileThemeInMemory(theme, path.join(root, EMAIL_TOKENS));
    if (!res.ok) {
      out.push(finding({ check: 'TOK-10', severity: 'critical', area: 'tokens', artifact: EMAIL_TOKENS, message: `The generated theme does not compile: ${res.errors.slice(0, 3).map((e) => e.message).join(' | ')}`, recommended_fix: 'Fix the token value that produces the invalid attribute.', owner_skill: OWNER }));
    }
    const onDisk = path.join(root, THEME);
    if (fs.existsSync(onDisk) && fs.readFileSync(onDisk, 'utf8') !== theme) {
      out.push(finding({ check: 'TOK-10', severity: 'warning', area: 'tokens', artifact: THEME, message: 'design/theme.mjml does not match the current email tokens.', recommended_fix: 'node kit/cli.mjs tokens theme --store <store_id>', owner_skill: OWNER }));
    }
  }
  return out;
}

export { CONTRAST };
