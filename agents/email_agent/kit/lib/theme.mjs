// Theme generator (PRD §14.3): email.tokens.json → design/theme.mjml, deterministically.
// Per-email sources contain no literal colours, fonts or sizes; they reference the mj-class names below.
// The class names are a contract with the template builder (kit/CONTRACTS.md §5): names may be added, never renamed.
//
// mj-class names (each also sets a css-class hook `ek-<name>` used by the dark-mode rules):
//   Sections : section, section-header, section-footer, section-tight, section-band
//   Text     : h1, h2, h3, text, lead, small, muted, footer-text, label, value, code, price
//   Actions  : btn-primary, btn-secondary
//   Media    : logo, img, thumb, hero-img
//   Other    : divider, spacer
// Utility CSS classes for raw HTML inside mj-text / mj-raw / mj-table: ek-link, ek-footer-link, ek-wordmark, ek-table, ek-preheader

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const val = (t) => t.$value;
const px = (t) => `${t.$value.value}px`;
const stack = (t) => t.$value.map((f) => (/^[a-z-]+$/.test(f) ? f : `'${f.replace(/'/g, '')}'`)).join(', ');

/** Attribute list → `a="b" c="d"`. */
const attrs = (o) => Object.entries(o).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => `${k}="${esc(v)}"`).join(' ');
const cls = (name, o) => `    <mj-class name="${name}" ${attrs({ 'css-class': `ek-${name}`, ...o })} />`;

/**
 * @param {object} t parsed email.tokens.json (valid against urn:emailkit:email-tokens)
 * @returns {string} contents of design/theme.mjml — an MJML head fragment for mj-include
 */
export function renderTheme(t) {
  const c = t.color, d = t.color.dark, sp = t.space;
  const body = stack(t.font.body), heading = stack(t.font.heading);
  const align = val(t.layout.textAlign);
  const text = { 'font-family': body, 'font-size': px(t.size.body), 'line-height': px(t.lineHeight.body), 'font-weight': val(t.weight.body), color: val(c.text.body), align };
  const headingBase = { 'font-family': heading, 'font-weight': val(t.weight.heading), color: val(c.text.heading), align };
  const ratio = t.lineHeight.heading.$value.value / t.size.h1.$value.value;
  const lh = (size) => `${Math.round(size.$value.value * ratio)}px`;
  const btn = {
    'font-family': body, 'font-size': px(t.size.body), 'font-weight': val(t.weight.button), 'border-radius': px(t.radius.button),
    'inner-padding': `${px(t.button.paddingY)} ${px(t.button.paddingX)}`, 'text-transform': val(t.button.textTransform),
    'letter-spacing': px(t.button.letterSpacing), align: val(t.layout.buttonAlign), padding: `${px(sp.sm)} 0 ${px(sp.md)} 0`,
    ...(val(t.layout.buttonWidth) === 'full' ? { width: '100%' } : {}),
  };
  const fonts = [];
  for (const f of [t.font.heading, t.font.body]) {
    const web = f.$extensions?.['dev.emailkit']?.webfont;
    if (web?.href && /^https:\/\//.test(web.href) && !fonts.some((x) => x.name === f.$value[0])) fonts.push({ name: f.$value[0], href: web.href });
  }
  const sectionPad = `0 ${px(sp.lg)}`;
  const dark = [
    `body, .ek-page { background-color: ${val(d.surface.page)} !important; }`,
    `.ek-section, .ek-section-header, .ek-section-tight, .ek-section > table, .ek-section-header > table, .ek-section-tight > table, .ek-section td, .ek-section-header td, .ek-section-tight td { background-color: ${val(d.surface.content)} !important; }`,
    `.ek-section-footer, .ek-section-footer > table, .ek-section-footer td, .ek-section-band, .ek-section-band > table, .ek-section-band td { background-color: ${val(d.surface.footer)} !important; }`,
    `.ek-h1 div, .ek-h2 div, .ek-h3 div, .ek-h1 h1, .ek-h2 h2, .ek-h3 h3, .ek-value div, .ek-price div, .ek-code div, .ek-wordmark { color: ${val(d.text.heading)} !important; }`,
    `.ek-text div, .ek-lead div, .ek-text p, .ek-lead p, .ek-text li, .ek-table td, .ek-table th { color: ${val(d.text.body)} !important; }`,
    `.ek-small div, .ek-muted div, .ek-label div { color: ${val(d.text.muted)} !important; }`,
    `.ek-footer-text div, .ek-footer-text p, a.ek-footer-link { color: ${val(d.text.footer)} !important; }`,
    `a.ek-link, .ek-text a, .ek-lead a, .ek-small a { color: ${val(d.text.link)} !important; }`,
    `.ek-btn-primary td, .ek-btn-primary a, .ek-btn-primary p { background-color: ${val(d.action.primary.fill)} !important; color: ${val(d.action.primary.text)} !important; }`,
    `.ek-btn-secondary td, .ek-btn-secondary a, .ek-btn-secondary p { background-color: ${val(d.surface.content)} !important; color: ${val(d.text.link)} !important; border-color: ${val(d.border.default)} !important; }`,
    `.ek-divider p, .ek-table td, .ek-table th { border-color: ${val(d.border.default)} !important; }`,
  ];
  // Outlook.com duplicates: [data-ogsc] for text colours, [data-ogsb] for backgrounds (rule D-02).
  const ogs = dark.map((rule) => {
    const [sel, decl] = [rule.slice(0, rule.indexOf('{')).trim(), rule.slice(rule.indexOf('{'))];
    return `${sel.split(',').map((s) => `[data-ogsc] ${s.trim()}, [data-ogsb] ${s.trim()}`).join(', ')} ${decl}`;
  });

  return `<!-- Generated by email-kit from design/email.tokens.json. Do not edit: run "node kit/cli.mjs tokens theme". -->
<mjml>
  <mj-head>
${fonts.map((f) => `    <mj-font ${attrs(f)} />`).join('\n')}${fonts.length ? '\n' : ''}    <mj-raw>
      <meta name="color-scheme" content="light dark">
      <meta name="supported-color-schemes" content="light dark">
    </mj-raw>
    <mj-attributes>
    <mj-all ${attrs({ 'font-family': body })} />
    <mj-body ${attrs({ 'background-color': val(c.surface.page), width: px(t.layout.contentWidth), 'css-class': 'ek-page' })} />
    <mj-section ${attrs({ 'background-color': val(c.surface.content), padding: sectionPad })} />
    <mj-column ${attrs({ padding: '0' })} />
    <mj-text ${attrs({ ...text, padding: `0 0 ${px(sp.md)} 0` })} />
    <mj-button ${attrs({ ...btn, 'background-color': val(c.action.primary.fill), color: val(c.action.primary.text) })} />
    <mj-image ${attrs({ padding: `0 0 ${px(sp.md)} 0`, align })} />
    <mj-divider ${attrs({ 'border-color': val(c.border.default), 'border-width': px(t.border.width), 'border-style': 'solid', padding: `${px(sp.sm)} 0 ${px(sp.md)} 0` })} />
    <mj-table ${attrs({ ...text, padding: `0 0 ${px(sp.md)} 0`, 'css-class': 'ek-table' })} />
${cls('section', { 'background-color': val(c.surface.content), padding: sectionPad })}
${cls('section-header', { 'background-color': val(c.surface.content), padding: `${px(sp.lg)} ${px(sp.lg)} ${px(sp.sm)} ${px(sp.lg)}` })}
${cls('section-tight', { 'background-color': val(c.surface.content), padding: `0 ${px(sp.lg)}` })}
${cls('section-band', { 'background-color': val(c.surface.footer), padding: `${px(sp.md)} ${px(sp.lg)} 0 ${px(sp.lg)}` })}
${cls('section-footer', { 'background-color': val(c.surface.footer), padding: `${px(sp.lg)} ${px(sp.lg)} ${px(sp.md)} ${px(sp.lg)}` })}
${cls('h1', { ...headingBase, 'font-size': px(t.size.h1), 'line-height': px(t.lineHeight.heading), padding: `${px(sp.sm)} 0 ${px(sp.md)} 0` })}
${cls('h2', { ...headingBase, 'font-size': px(t.size.h2), 'line-height': lh(t.size.h2), padding: `${px(sp.sm)} 0 ${px(sp.sm)} 0` })}
${cls('h3', { ...headingBase, 'font-size': px(t.size.h3), 'line-height': lh(t.size.h3), padding: `${px(sp.xs)} 0 ${px(sp.sm)} 0` })}
${cls('text', { ...text, padding: `0 0 ${px(sp.md)} 0` })}
${cls('lead', { ...text, 'font-size': px(t.size.h3), 'line-height': lh(t.size.h3), padding: `0 0 ${px(sp.md)} 0` })}
${cls('small', { ...text, 'font-size': px(t.size.small), 'line-height': `${Math.round(t.size.small.$value.value * 1.5)}px`, color: val(c.text.muted), padding: `0 0 ${px(sp.sm)} 0` })}
${cls('muted', { ...text, color: val(c.text.muted), padding: `0 0 ${px(sp.md)} 0` })}
${cls('label', { ...text, 'font-size': px(t.size.small), 'line-height': `${Math.round(t.size.small.$value.value * 1.5)}px`, color: val(c.text.muted), padding: `0 0 ${px(sp.xs)} 0` })}
${cls('value', { ...text, 'font-weight': val(t.weight.bold), color: val(c.text.heading), padding: `0 0 ${px(sp.sm)} 0` })}
${cls('price', { ...text, 'font-weight': val(t.weight.bold), color: val(c.text.heading), padding: `0 0 ${px(sp.sm)} 0`, align: 'right' })}
${cls('code', { 'font-family': "'Courier New', Courier, monospace", 'font-size': px(t.size.h1), 'line-height': px(t.lineHeight.heading), 'font-weight': val(t.weight.bold), 'letter-spacing': '4px', color: val(c.text.heading), align, padding: `${px(sp.sm)} 0 ${px(sp.md)} 0` })}
${cls('footer-text', { ...text, 'font-size': px(t.size.small), 'line-height': `${Math.round(t.size.small.$value.value * 1.5)}px`, color: val(c.text.footer), padding: `0 0 ${px(sp.sm)} 0` })}
${cls('btn-primary', { ...btn, 'background-color': val(c.action.primary.fill), color: val(c.action.primary.text) })}
${cls('btn-secondary', { ...btn, 'background-color': val(c.surface.content), color: val(c.action.secondary.text), border: `${px(t.border.width)} solid ${val(c.action.secondary.border)}` })}
${cls('logo', { width: px(t.logo.width), align: val(t.layout.headerAlign), padding: '0' })}
${cls('img', { 'border-radius': px(t.radius.image), padding: `0 0 ${px(sp.md)} 0` })}
${cls('hero-img', { 'border-radius': px(t.radius.image), padding: `0 0 ${px(sp.md)} 0`, 'fluid-on-mobile': 'true' })}
${cls('thumb', { width: '64px', 'border-radius': px(t.radius.image), padding: `0 ${px(sp.sm)} ${px(sp.sm)} 0`, align: 'left' })}
${cls('divider', { 'border-color': val(c.border.default), 'border-width': px(t.border.width), 'border-style': 'solid', padding: `${px(sp.sm)} 0 ${px(sp.md)} 0` })}
${cls('spacer', { height: px(sp.md) })}
    </mj-attributes>
    <mj-style inline="inline">
      a.ek-link, .ek-text a, .ek-lead a, .ek-small a { color: ${val(c.text.link)}; text-decoration: underline; }
      a.ek-footer-link { color: ${val(c.text.footer)}; text-decoration: underline; }
      .ek-wordmark { font-family: ${heading}; font-size: ${px(t.size.h3)}; font-weight: ${val(t.weight.heading)}; color: ${val(c.text.heading)}; text-decoration: none; }
      .ek-table td, .ek-table th { padding: ${px(sp.sm)} 0; border-bottom: ${px(t.border.width)} solid ${val(c.border.default)}; text-align: left; vertical-align: top; }
      .ek-text h1, .ek-text h2, .ek-text h3, .ek-h1 h1, .ek-h2 h2, .ek-h3 h3 { margin: 0; font-size: inherit; line-height: inherit; font-weight: inherit; font-family: inherit; color: inherit; }
      .ek-text p, .ek-lead p, .ek-footer-text p, .ek-small p, .ek-muted p { margin: 0; }
    </mj-style>
    <mj-style>
      :root { color-scheme: light dark; supported-color-schemes: light dark; }
      .ek-btn-primary a:hover, .ek-btn-secondary a:hover { opacity: 0.9; }
      @media (prefers-color-scheme: dark) {
        ${dark.join('\n        ')}
      }
      ${ogs.join('\n      ')}
    </mj-style>
  </mj-head>
</mjml>
`;
}
