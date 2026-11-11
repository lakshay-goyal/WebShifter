// tokens convert <css-colour> [--on <background>]        — any CSS colour → opaque sRGB hex
// tokens contrast <fg> <bg> [--min <ratio>] [--adjust text|background] — WCAG ratio, thresholds, nearest passing colour
// tokens check --store <id>                               — same findings as `validate tokens`
// tokens theme --store <id>                               — design/theme.mjml + design/token-preview.{html,png}
// tokens rasterize --store <id> <svg-file> [--width <px>] — SVG logo → PNG at 2× under assets/
// Colour maths is culori's (kit/lib/tokens.mjs). Nothing here decides a brand role.
import fs from 'node:fs';
import path from 'node:path';
import { EXIT, UsageError, need } from '../lib/cli.mjs';
import { storeDir, inStore, readJson, toPosix, WORKSPACE_DIR } from '../lib/paths.mjs';
import { finding, findingsResult } from '../lib/findings.mjs';
import { validateFamily } from './validate.mjs';
import { renderTheme } from '../lib/theme.mjs';
import { compileMjml, THEME_INCLUDE } from '../lib/mjml.mjs';
import { chromiumInstalled, launchChromium } from '../lib/env.mjs';
import { convertColour, contrast, adjustForContrast, ColourError, CONTRAST } from '../lib/tokens.mjs';
import { renderTokenPreview } from '../lib/tokens-preview.mjs';
import { imageInfo } from '../lib/tokens-image.mjs';
import { EMAIL_TOKENS, BRAND_TOKENS } from '../lib/rules/tokens.mjs';

export const meta = {
  summary: 'Colour conversion, contrast, email-token checks, theme and preview, SVG logo rasterising',
  usage: [
    'tokens convert <css-colour> [--on <background>]',
    'tokens contrast <foreground> <background> [--min <ratio>] [--adjust text|background]',
    'tokens check --store <id>',
    'tokens theme --store <id> [--force]',
    'tokens rasterize --store <id> <svg-file> [--width <display px>]',
  ],
};

const OWNER = 'design-system-extractor';
const colourCall = (fn) => { try { return fn(); } catch (err) { if (err instanceof ColourError) throw new UsageError(err.message); throw err; } };

function runConvert(args) {
  const input = args._.slice(1).join(' ').trim();
  if (!input) throw new UsageError('Give a CSS colour, in quotes: tokens convert "oklch(62% 0.19 255)"');
  const on = typeof args.flags.on === 'string' ? args.flags.on : undefined;
  const res = colourCall(() => convertColour(input, { on }));
  const dtcg = { colorSpace: 'srgb', components: res.components, hex: res.hex };
  return {
    code: EXIT.OK,
    summary: [res.hex, ...res.notes.map((n) => `  note: ${n}`), `  brand token $value: ${JSON.stringify(dtcg)}`],
    data: { ...res, dtcg },
  };
}

function runContrast(args) {
  const [, fg, bg] = args._;
  if (!fg || !bg) throw new UsageError('Give the foreground and the background: tokens contrast "#6b7280" "#ffffff"');
  let min = null;
  if (args.flags.min !== undefined) {
    min = Number(args.flags.min);
    if (!(min >= 1 && min <= 21)) throw new UsageError('--min must be a ratio between 1 and 21 (4.5 for body text, 3 for large text and button boundaries).');
  }
  const which = args.flags.adjust === undefined ? 'text' : String(args.flags.adjust);
  if (!['text', 'background'].includes(which)) throw new UsageError('--adjust takes "text" (default) or "background" (for example a button fill).');
  const res = colourCall(() => contrast(fg, bg));
  const word = (ok) => (ok ? 'pass' : 'FAIL');
  const summary = [
    `${res.foreground} on ${res.background} — ${res.ratio.toFixed(2)}:1`,
    `  ${CONTRAST.body}:1 body text: ${word(res.passes.body_text_4_5)}`,
    `  ${CONTRAST.large}:1 large text (24 px or more, or 19 px bold) and button boundaries: ${word(res.passes.large_text_or_boundary_3)}`,
    ...res.notes.map((n) => `  note: ${n}`),
  ];
  const target = min ?? CONTRAST.body;
  let adjustment = null;
  if (res.exact < target) {
    adjustment = colourCall(() => adjustForContrast(fg, bg, { min: target, which }));
    if (adjustment.changed) {
      const pair = which === 'text' ? `${adjustment.adjusted} on ${res.background}` : `${res.foreground} on ${adjustment.adjusted}`;
      summary.push(`  nearest ${which} colour that reaches ${target}:1 — ${adjustment.adjusted} (${adjustment.direction}; ${pair} = ${adjustment.adjusted_ratio.toFixed(2)}:1)`);
      summary.push(`  record: original ${adjustment.original} (${adjustment.original_ratio.toFixed(2)}:1) → adjusted ${adjustment.adjusted} (${adjustment.adjusted_ratio.toFixed(2)}:1)`);
    } else summary.push(`  no ${which} colour reaches ${target}:1 against the other colour; change the other colour instead (--adjust ${which === 'text' ? 'background' : 'text'}).`);
  }
  const failed = min !== null && res.exact < min;
  if (min !== null) summary.push(`  required ${min}:1: ${word(!failed)}`);
  return { code: failed ? EXIT.FINDINGS : EXIT.OK, summary, data: { foreground: res.foreground, background: res.background, ratio: res.ratio, passes: res.passes, required: min, meets_required: min === null ? null : !failed, adjustment } };
}

async function runCheck(store) {
  const { files, findings } = await validateFamily(store, 'tokens');
  for (const rel of [BRAND_TOKENS, EMAIL_TOKENS]) {
    if (!files.includes(rel)) findings.push(finding({ check: 'TOK-00', severity: 'critical', area: 'tokens', artifact: rel, message: `${rel} does not exist yet.`, recommended_fix: 'Follow skills/design-system-extractor/SKILL.md steps 3 and 4.', owner_skill: OWNER }));
  }
  return findingsResult(findings, { label: `tokens check (${files.length} file${files.length === 1 ? '' : 's'})`, data: { store, files } });
}

function writeIfChanged(file, content) {
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === content) return false;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return true;
}

async function runTheme(store, args) {
  const root = storeDir(store);
  const { files, findings } = await validateFamily(store, 'tokens');
  if (!files.includes(EMAIL_TOKENS)) throw new UsageError(`${EMAIL_TOKENS} does not exist for store ${store}. Write the email tokens first.`);
  if (findings.some((f) => f.check === 'SCHEMA' && f.artifact === EMAIL_TOKENS)) {
    return findingsResult(findings.filter((f) => f.check === 'SCHEMA'), { label: 'tokens theme: email tokens are not schema-valid; nothing written', data: { store, written: [] } });
  }
  const tokens = readJson(path.join(root, EMAIL_TOKENS));
  const designDir = path.join(root, 'design');
  const themeFile = path.join(designDir, 'theme.mjml'), htmlFile = path.join(designDir, 'token-preview.html'), pngFile = path.join(designDir, 'token-preview.png');
  const written = [], unchanged = [], notes = [];
  const track = (changed, rel) => (changed ? written : unchanged).push(rel);

  track(writeIfChanged(themeFile, renderTheme(tokens)), 'design/theme.mjml');
  const htmlChanged = writeIfChanged(htmlFile, renderTokenPreview(tokens, { store }));
  track(htmlChanged, 'design/token-preview.html');

  // The theme must compile through the same include every email source uses.
  const out = [];
  const probeDir = path.join(root, '.theme-check'); // removed again below; three levels deep so the standard include path resolves
  const probe = path.join(probeDir, 'email', 'en', 'source.mjml');
  const source = `<mjml lang="en"><mj-head><mj-title>Theme check</mj-title>${THEME_INCLUDE}</mj-head><mj-body>
<mj-section mj-class="section-header"><mj-column><mj-text mj-class="h1"><h1>Heading</h1></mj-text></mj-column></mj-section>
<mj-section mj-class="section"><mj-column><mj-text mj-class="text">Body</mj-text><mj-button mj-class="btn-primary" href="https://example.test/">Primary</mj-button>
<mj-button mj-class="btn-secondary" href="https://example.test/">Secondary</mj-button><mj-divider mj-class="divider" /></mj-column></mj-section>
<mj-section mj-class="section-footer"><mj-column><mj-text mj-class="footer-text">Footer</mj-text></mj-column></mj-section></mj-body></mjml>`;
  fs.mkdirSync(path.dirname(probe), { recursive: true });
  fs.writeFileSync(probe, source);
  let compiled;
  try { compiled = await compileMjml(source, { filePath: probe, designDir }); } finally { fs.rmSync(probeDir, { recursive: true, force: true }); }
  if (!compiled.ok) {
    out.push(finding({ check: 'TOK-10', severity: 'critical', area: 'tokens', artifact: 'design/theme.mjml', message: `The theme does not compile in a minimal template: ${compiled.errors.slice(0, 3).map((e) => e.message).join(' | ')}`, recommended_fix: 'Fix the email token that produces the invalid attribute, then re-run tokens theme.', owner_skill: OWNER }));
  }

  // Preview image: needs Chromium; its absence is a warning, not a failure.
  const needPng = htmlChanged || !fs.existsSync(pngFile) || args.flags.force === true;
  if (!needPng) unchanged.push('design/token-preview.png');
  else if (!(await chromiumInstalled())) notes.push('warning: Chromium is not installed, so design/token-preview.png was not rendered (node kit/cli.mjs setup). Open design/token-preview.html instead.');
  else {
    let browser;
    try {
      browser = await launchChromium();
      const page = await browser.newPage({ viewport: { width: 900, height: 1200 }, deviceScaleFactor: 1 });
      await page.goto(`file://${htmlFile}`, { waitUntil: 'load' });
      await page.screenshot({ path: pngFile, fullPage: true, animations: 'disabled' });
      written.push('design/token-preview.png');
    } catch (err) {
      notes.push(`warning: design/token-preview.png was not rendered (${String(err.message).split('\n')[0]}). Open design/token-preview.html instead.`);
    } finally { await browser?.close(); }
  }

  const rules = findings.filter((f) => f.check !== 'SCHEMA' && !(f.check === 'TOK-10' && f.artifact === 'design/theme.mjml' && f.severity === 'warning'));
  const critical = rules.filter((f) => f.severity === 'critical').length;
  if (critical) notes.push(`note: tokens check reports ${critical} critical finding(s); run node kit/cli.mjs tokens check --store ${store} and fix them before recording the stage.`);
  const svgLogo = rules.find((f) => f.check === 'TOK-08' && /SVG/.test(f.message));
  if (svgLogo) notes.push(`note: the logo is an SVG. Rasterise it: ${svgLogo.recommended_fix.replace('<store_id>', store)}`);
  const res = findingsResult(out, { label: `tokens theme: ${written.length} written, ${unchanged.length} unchanged`, data: { store, written, unchanged, compiled: compiled.ok } });
  res.summary.push(...written.map((w) => `  wrote ${w}`), ...unchanged.map((w) => `  unchanged ${w}`), `  theme compiles in a minimal template: ${compiled.ok ? 'yes' : 'NO'}`, ...notes.map((n) => `  ${n}`));
  res.data.notes = notes;
  return res;
}

async function runRasterize(store, args) {
  const given = args._[1];
  if (!given) throw new UsageError('Give the SVG file: tokens rasterize --store <id> site/assets/logo-header.svg');
  const root = storeDir(store);
  if (!fs.existsSync(root)) throw new UsageError(`Store ${store} does not exist. Run: node kit/cli.mjs init ${store} --url <url>`);
  const candidates = [path.resolve(root, given), path.resolve(WORKSPACE_DIR, given), path.resolve(given)];
  const svgFile = candidates.find((c) => fs.existsSync(c) && fs.statSync(c).isFile());
  if (!svgFile) throw new UsageError(`SVG file not found: ${given} (looked in the store directory and the workspace).`);
  const buf = fs.readFileSync(svgFile);
  const info = imageInfo(buf);
  if (info.format !== 'svg') throw new UsageError(`${given} is not an SVG file${info.format ? ` (it is ${info.format.toUpperCase()}, which needs no rasterising)` : ''}.`);
  let width = info.width;
  if (args.flags.width !== undefined) {
    width = Number(args.flags.width);
    if (!(width >= 8 && width <= 600)) throw new UsageError('--width is the display width in px, between 8 and 600.');
  }
  if (!(width > 0)) throw new UsageError('The SVG declares no width or viewBox. Give the display width: --width <px>');
  width = Math.round(Math.min(width, 600));
  const ratio = info.width > 0 && info.height > 0 ? info.height / info.width : null;

  const browser = await launchChromium(); // EnvError (exit 2) when Chromium cannot run
  const name = `${path.basename(svgFile).replace(/\.svg$/i, '').replace(/[^a-zA-Z0-9_-]+/g, '-') || 'logo'}-2x.png`;
  const outRel = `assets/${name}`;
  const outFile = inStore(store, outRel);
  let display;
  try {
    const page = await browser.newPage({ viewport: { width: Math.max(width + 40, 200), height: 400 }, deviceScaleFactor: 2 });
    await page.setContent(`<!doctype html><html><body style="margin:0;background:transparent"><img id="logo" alt="" style="display:block;width:${width}px;${ratio ? `height:${Math.round(width * ratio)}px;` : 'height:auto;'}" src="data:image/svg+xml;base64,${buf.toString('base64')}"></body></html>`, { waitUntil: 'load' });
    const el = page.locator('#logo');
    const box = await el.boundingBox();
    if (!box || box.height < 1) throw new UsageError('The SVG rendered with no visible size; it may be empty or malformed.');
    display = { width: Math.round(box.width), height: Math.round(box.height) };
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    await el.screenshot({ path: outFile, omitBackground: true });
  } finally { await browser.close(); }
  const png = imageInfo(fs.readFileSync(outFile));
  return {
    code: EXIT.OK,
    summary: [
      `Rasterised ${toPosix(path.relative(root, svgFile)).startsWith('..') ? given : toPosix(path.relative(root, svgFile))} → ${outRel} (${png.width}×${png.height} px, transparent background)`,
      `  email tokens: logo.file "${outRel}", logo.width ${display.width}px, logo.height ${display.height}px, logo.needsHosting true, logo.src ""`,
      '  The PNG has no public URL yet: it must be hosted before templates can show it.',
    ],
    data: { store, file: outRel, pixel_width: png.width, pixel_height: png.height, display_width: display.width, display_height: display.height, needs_hosting: true },
  };
}

export async function run({ args }) {
  const sub = args._[0];
  if (sub === 'convert') return runConvert(args);
  if (sub === 'contrast') return runContrast(args);
  if (sub === 'check') return runCheck(need(args, 'store'));
  if (sub === 'theme') return runTheme(need(args, 'store'), args);
  if (sub === 'rasterize') return runRasterize(need(args, 'store'), args);
  throw new UsageError(sub ? `Unknown tokens subcommand "${sub}".` : 'Say what to do: convert, contrast, check, theme or rasterize.');
}
