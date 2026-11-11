// design/token-preview.html: swatches, type specimens and button samples rendered from email.tokens.json (PRD §13.7).
// Deterministic: same tokens → same bytes. A plain web page for a reviewer, not an email.
import { walkTokens, getToken, traceOf, ratioOf, shownRatio, contrastPairs } from './tokens.mjs';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const stack = (families) => families.map((f) => (/^[a-z-]+$/.test(f) ? f : `'${String(f).replace(/'/g, '')}'`)).join(', ');

/**
 * @param {object} t parsed, schema-valid email.tokens.json
 * @param {{store?:string}} [opts]
 * @returns {string} HTML document
 */
export function renderTokenPreview(t, { store = '' } = {}) {
  const v = (p) => getToken(t, p)?.$value;
  const px = (p) => `${v(p)?.value ?? 0}px`;
  const conf = (p) => traceOf(getToken(t, p)).confidence ?? '';
  const body = stack(v('font.body')), heading = stack(v('font.heading'));

  const swatches = [];
  walkTokens(t.color, (p, tok) => swatches.push({ path: `color.${p}`, hex: tok.$value, confidence: traceOf(tok).confidence, dark: p.startsWith('dark.') }), '');
  const swatch = (s) => `<div class="sw"><div class="chip" style="background:${esc(s.hex)}"></div><div class="meta"><b>${esc(s.path.replace(/^color\.(dark\.)?/, ''))}</b><br>${esc(s.hex)}<br><span class="c c-${esc(s.confidence)}">${esc(s.confidence)}</span></div></div>`;

  const rows = contrastPairs(t).map((p) => {
    const fg = v(p.text), bg = v(p.background);
    const ratio = ratioOf(fg, bg);
    return `<tr><td>${esc(p.label)}</td><td><span class="pair" style="color:${esc(fg)};background:${esc(bg)}">Sample Aa</span></td><td>${esc(fg)} on ${esc(bg)}</td><td>${shownRatio(ratio).toFixed(2)}:1</td><td>${p.min}:1</td><td class="${ratio >= p.min ? 'ok' : 'bad'}">${ratio >= p.min ? 'pass' : 'FAIL'}</td></tr>`;
  });

  const specimen = (scope, label) => {
    const c = (p) => v(`${scope}.${p}`);
    const secondaryText = scope === 'color' ? v('color.action.secondary.text') : c('text.link');
    const secondaryBorder = scope === 'color' ? v('color.action.secondary.border') : c('border.default');
    const btn = `display:inline-block;font-family:${body};font-size:${px('size.body')};font-weight:${v('weight.button')};padding:${px('button.paddingY')} ${px('button.paddingX')};border-radius:${px('radius.button')};text-transform:${v('button.textTransform')};letter-spacing:${px('button.letterSpacing')};text-decoration:none;`;
    return `<div class="spec" style="background:${esc(c('surface.page'))}">
  <div class="label">${esc(label)}</div>
  <div style="max-width:${px('layout.contentWidth')};margin:0 auto;">
    <div style="background:${esc(c('surface.content'))};padding:${px('space.lg')};text-align:${esc(v('layout.textAlign'))};">
      <div style="font-family:${heading};font-weight:${v('weight.heading')};font-size:${px('size.h1')};line-height:${px('lineHeight.heading')};color:${esc(c('text.heading'))};margin:0 0 ${px('space.md')};">Heading one — ${px('size.h1')}</div>
      <div style="font-family:${heading};font-weight:${v('weight.heading')};font-size:${px('size.h2')};color:${esc(c('text.heading'))};margin:0 0 ${px('space.sm')};">Heading two — ${px('size.h2')}</div>
      <div style="font-family:${heading};font-weight:${v('weight.heading')};font-size:${px('size.h3')};color:${esc(c('text.heading'))};margin:0 0 ${px('space.sm')};">Heading three — ${px('size.h3')}</div>
      <div style="font-family:${body};font-weight:${v('weight.body')};font-size:${px('size.body')};line-height:${px('lineHeight.body')};color:${esc(c('text.body'))};margin:0 0 ${px('space.md')};">Body text at ${px('size.body')} with a <span style="color:${esc(c('text.link'))};text-decoration:underline;">text link</span>. The quick brown fox jumps over the lazy dog.</div>
      <div style="font-family:${body};font-size:${px('size.small')};color:${esc(c('text.muted'))};margin:0 0 ${px('space.md')};">Small muted text at ${px('size.small')}.</div>
      <div style="margin:0 0 ${px('space.md')};"><span style="${btn}background:${esc(c('action.primary.fill'))};color:${esc(c('action.primary.text'))};">Primary button</span>
        &nbsp; <span style="${btn}background:${esc(c('surface.content'))};color:${esc(secondaryText)};border:${px('border.width')} solid ${esc(secondaryBorder)};">Secondary button</span></div>
      <div style="border-top:${px('border.width')} solid ${esc(c('border.default'))};height:0;"></div>
    </div>
    <div style="background:${esc(c('surface.footer'))};padding:${px('space.lg')};font-family:${body};font-size:${px('size.small')};color:${esc(c('text.footer'))};">Footer text on the footer surface.</div>
  </div>
</div>`;
  };

  const logoFile = v('logo.file');
  const logo = logoFile
    ? `<div class="logos"><div class="logo-bg" style="background:${esc(v('color.surface.content'))}"><img src="../${esc(logoFile)}" width="${v('logo.width')?.value}" height="${v('logo.height')?.value}" alt="${esc(v('logo.alt'))}"></div><div class="logo-bg" style="background:${esc(v('color.dark.surface.content'))}"><img src="../${esc(logoFile)}" width="${v('logo.width')?.value}" height="${v('logo.height')?.value}" alt="${esc(v('logo.alt'))}"></div></div>
<p class="note">${esc(logoFile)} — display ${px('logo.width')} × ${px('logo.height')} · needs hosting: ${v('logo.needsHosting')} · dark-safe: ${v('logo.darkSafe')}</p>`
    : '<p class="note">No logo file. Templates show the business name as a text wordmark.</p>';

  const dims = ['size.h1', 'size.h2', 'size.h3', 'size.body', 'size.small', 'lineHeight.heading', 'lineHeight.body', 'radius.button', 'radius.card', 'radius.image',
    'space.xs', 'space.sm', 'space.md', 'space.lg', 'space.xl', 'border.width', 'button.paddingY', 'button.paddingX', 'layout.contentWidth']
    .map((p) => `<tr><td>${esc(p)}</td><td>${px(p)}</td><td><span class="c c-${esc(conf(p))}">${esc(conf(p))}</span></td></tr>`);
  const fonts = ['font.heading', 'font.body'].map((p) => `<tr><td>${esc(p)}</td><td>${esc(v(p).join(', '))}</td><td><span class="c c-${esc(conf(p))}">${esc(conf(p))}</span></td></tr>`);

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Email token preview${store ? ` — ${esc(store)}` : ''}</title>
<style>
  body { margin: 0; padding: 24px; font: 14px/1.45 -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif; color: #111827; background: #ffffff; }
  h1 { font-size: 20px; margin: 0 0 4px; } h2 { font-size: 15px; margin: 28px 0 10px; border-bottom: 1px solid #e5e7eb; padding-bottom: 4px; }
  .note { color: #4b5563; margin: 6px 0; }
  .grid { display: flex; flex-wrap: wrap; gap: 10px; }
  .sw { width: 150px; border: 1px solid #d1d5db; border-radius: 6px; overflow: hidden; background: #ffffff; }
  .chip { height: 48px; border-bottom: 1px solid #d1d5db; } .meta { padding: 6px 8px; font-size: 12px; }
  .c { font-size: 11px; padding: 0 6px; border-radius: 8px; background: #e5e7eb; } .c-default, .c-low { background: #fde68a; }
  table { border-collapse: collapse; width: 100%; } td, th { text-align: left; padding: 5px 8px; border-bottom: 1px solid #e5e7eb; font-size: 13px; vertical-align: middle; }
  .pair { display: inline-block; padding: 3px 10px; border: 1px solid #d1d5db; } .ok { color: #166534; font-weight: 600; } .bad { color: #b91c1c; font-weight: 700; }
  .spec { padding: 20px; margin: 0 0 14px; border: 1px solid #d1d5db; } .label { font-size: 12px; color: #6b7280; background: #ffffff; display: inline-block; padding: 1px 8px; margin-bottom: 10px; border-radius: 8px; }
  .logos { display: flex; gap: 12px; } .logo-bg { padding: 16px 24px; border: 1px solid #d1d5db; }
</style>
</head>
<body>
<h1>Email token preview${store ? ` — ${esc(store)}` : ''}</h1>
<p class="note">Generated from design/email.tokens.json. Tokens marked <span class="c c-default">default</span> or <span class="c c-low">low</span> need confirmation.</p>
<h2>Specimen</h2>
${specimen('color', 'Light')}
${specimen('color.dark', 'Dark palette (clients that honour prefers-color-scheme)')}
<h2>Colours — light</h2>
<div class="grid">${swatches.filter((s) => !s.dark).map(swatch).join('')}</div>
<h2>Colours — dark palette</h2>
<div class="grid">${swatches.filter((s) => s.dark).map(swatch).join('')}</div>
<h2>Contrast</h2>
<table><tr><th>Pair</th><th>Sample</th><th>Colours</th><th>Ratio</th><th>Required</th><th>Result</th></tr>
${rows.join('\n')}
</table>
<h2>Logo</h2>
${logo}
<h2>Fonts</h2>
<table><tr><th>Token</th><th>Stack</th><th>Confidence</th></tr>
${fonts.join('\n')}
</table>
<h2>Sizes, spacing and radius</h2>
<table><tr><th>Token</th><th>Value</th><th>Confidence</th></tr>
${dims.join('\n')}
</table>
</body>
</html>
`;
}
