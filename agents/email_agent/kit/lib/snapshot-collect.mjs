// The function evaluated inside each sampled page (PRD §13.3 steps 2–6). It only reads: no clicks, no input, no
// navigation. The one thing it changes is a `data-ek-shot` attribute on up to five elements, so the caller can take
// element screenshots. It is serialised into the page, so it must not reference anything outside its own body.

/** Fixed role list with selector heuristics, most specific first. `scope: 'content'` skips header, footer and nav. */
export const ROLES = [
  { role: 'page_background', selectors: ['body'] },
  { role: 'body_text', scope: 'content', pick: 'modal-size', selectors: ['main p', 'article p', '.rte p', '[role="main"] p', 'p'], fallback: 'body' },
  { role: 'h1', scope: 'content', selectors: ['main h1', 'h1'] },
  { role: 'h2', scope: 'content', selectors: ['main h2', 'h2'] },
  { role: 'h3', scope: 'content', selectors: ['main h3', 'h3'] },
  { role: 'link', scope: 'content', selectors: ['main p a', '.rte a', 'article a', 'p a', 'main a:not([class*="button" i]):not([class*="btn" i])'] },
  { role: 'primary_button', scope: 'content', not: '[class*="secondary" i], [class*="outline" i], [class*="tertiary" i]', selectors: [
    'form[action*="/cart/add"] button[type="submit"]', 'button[name="add"]', '.product-form__submit', '.single_add_to_cart_button',
    '[class*="add-to-cart" i]', '[class*="addtocart" i]', '.button--primary', '.btn-primary', '.btn--primary', '.button-primary',
    '.wp-block-button:not(.is-style-outline) .wp-block-button__link', 'a.button', 'button.button', 'a.btn', 'button.btn', 'main a[class*="button" i]', 'main button[type="submit"]',
  ] },
  { role: 'secondary_button', selectors: ['.button--secondary', '.btn-secondary', '.btn--secondary', '.button-secondary', '.btn-outline', '[class*="button--outline" i]', '.is-style-outline .wp-block-button__link'] },
  { role: 'header', selectors: ['header', '[role="banner"]', '#shopify-section-header', '.site-header', '.header'] },
  { role: 'footer', selectors: ['footer', '[role="contentinfo"]', '#shopify-section-footer', '.site-footer', '.footer'] },
  { role: 'product_card', selectors: ['.card-wrapper', '.product-card', '.card--product', 'li.product', '.grid__item .card', '[class*="product-card" i]', '[class*="productcard" i]', '.product-item', '.grid-product'] },
  { role: 'price', selectors: ['.price-item--regular', '.price .money', '.woocommerce-Price-amount', '.price', '[class*="price" i]'] },
  { role: 'badge', selectors: ['.badge', '.card__badge', '.onsale', '[class*="badge" i]', '[class*="label--sale" i]'] },
  { role: 'input', selectors: ['input[type="email"]', 'input[type="text"]', 'input[type="search"]', 'select', 'textarea'] },
];

export const STYLE_PROPS = ['color', 'background-color', 'font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'text-transform', 'border', 'border-radius', 'padding', 'box-shadow'];

/* eslint-disable no-undef */
export function collectInPage({ roles, styleProps, cssNames, maxProps }) {
  const cap = (s, n) => (typeof s === 'string' && s.length > n ? `${s.slice(0, n)}…` : s);
  const abs = (u) => { try { return new URL(u, document.baseURI).href; } catch { return null; } };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none';
  };
  const all = (sel, root = document) => { try { return [...root.querySelectorAll(sel)]; } catch { return []; } };
  const describe = (el) => {
    const classes = [...el.classList].slice(0, 3).map((c) => `.${c}`).join('');
    return `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${classes}`.slice(0, 120);
  };
  const transparent = (c) => !c || c === 'transparent' || /^rgba\(\s*\d+,\s*\d+,\s*\d+,\s*0\s*\)$/.test(c) || /\/\s*0\s*\)$/.test(c);
  const translucent = (c) => /^rgba\(/.test(c) || /\/\s*[0-9.]+%?\s*\)$/.test(c);
  const backgrounds = (el) => {
    let effective = null, backdrop = null;
    for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
      const bg = getComputedStyle(node).backgroundColor;
      if (transparent(bg)) continue;
      if (!effective) { effective = bg; if (!translucent(bg)) break; continue; }
      if (!translucent(bg)) { backdrop = bg; break; }
    }
    if (!effective) effective = 'rgb(255, 255, 255)';
    else if (translucent(effective) && !backdrop) backdrop = 'rgb(255, 255, 255)';
    return { effective, backdrop };
  };
  const styleOf = (el) => {
    const cs = getComputedStyle(el);
    const out = {};
    for (const p of styleProps) out[p] = cs.getPropertyValue(p).trim();
    if (!out.border) out.border = `${cs.borderTopWidth} ${cs.borderTopStyle} ${cs.borderTopColor}`;
    const bg = backgrounds(el);
    out['effective-background-color'] = bg.effective;
    if (bg.backdrop) out['backdrop-color'] = bg.backdrop;
    return out;
  };
  const chrome = 'header, footer, nav, [role="banner"], [role="contentinfo"], [role="navigation"]';

  // Roles ------------------------------------------------------------------------------------------------------
  const roleRecords = [];
  const picked = {};
  for (const def of roles) {
    let found = null;
    for (const selector of def.selectors) {
      let matches = all(selector).filter(visible);
      if (def.scope === 'content') matches = matches.filter((el) => !el.closest(chrome));
      if (def.not) matches = matches.filter((el) => { try { return !el.matches(def.not); } catch { return true; } });
      if (!matches.length) continue;
      let el = matches[0];
      if (def.pick === 'modal-size') {
        // Body text is the most common paragraph size; on a tie, the smaller one (a hero lead is not body text).
        const sizes = {};
        for (const m of matches.slice(0, 200)) { const size = parseFloat(getComputedStyle(m).fontSize) || 0; (sizes[size] = sizes[size] || []).push(m); }
        const best = Object.entries(sizes).sort((a, b) => b[1].length - a[1].length || Number(a[0]) - Number(b[0]))[0];
        if (best) el = best[1][0];
      }
      found = { el, count: matches.length, selector };
      break;
    }
    if (!found && def.fallback) {
      const el = document.querySelector(def.fallback);
      if (el) found = { el, count: 1, selector: def.fallback };
    }
    if (!found) continue;
    picked[def.role] = found.el;
    roleRecords.push({ role: def.role, selector: `${found.selector} → ${describe(found.el)}`, count: found.count, styles: styleOf(found.el) });
  }

  // Custom properties on :root and body --------------------------------------------------------------------------
  const names = new Set(cssNames || []);
  const scan = (text) => { for (const m of String(text || '').matchAll(/(--[A-Za-z0-9_-]+)\s*:/g)) names.add(m[1]); };
  for (const style of all('style')) scan(style.textContent);
  scan(document.documentElement.getAttribute('style'));
  scan(document.body && document.body.getAttribute('style'));
  const rootStyle = getComputedStyle(document.documentElement);
  const bodyStyle = document.body ? getComputedStyle(document.body) : null;
  const customProperties = [];
  for (const name of [...names].sort()) {
    if (customProperties.length >= maxProps) break;
    const rootValue = rootStyle.getPropertyValue(name).trim();
    const bodyValue = bodyStyle ? bodyStyle.getPropertyValue(name).trim() : '';
    if (rootValue) customProperties.push({ name, value: cap(rootValue, 300), scope: ':root' });
    if (bodyValue && bodyValue !== rootValue) customProperties.push({ name, value: cap(bodyValue, 300), scope: 'body' });
  }

  // Fonts ------------------------------------------------------------------------------------------------------
  const faceSources = {};
  for (const sheet of [...document.styleSheets]) {
    let rules;
    try { rules = sheet.cssRules; } catch { continue; } // cross-origin sheet
    for (const rule of [...(rules || [])]) {
      if (rule.type !== 5) continue; // CSSFontFaceRule
      const family = rule.style.getPropertyValue('font-family').replace(/^["']|["']$/g, '').trim();
      if (family && !faceSources[family]) faceSources[family] = cap(rule.style.getPropertyValue('src').trim(), 300);
    }
  }
  const fonts = [];
  const seenFonts = new Set();
  try {
    for (const face of document.fonts) {
      const family = String(face.family).replace(/^["']|["']$/g, '');
      const key = `${family}|${face.weight}|${face.style}`;
      if (seenFonts.has(key)) continue;
      seenFonts.add(key);
      fonts.push({ family, weight: String(face.weight), style: String(face.style), status: String(face.status), source: faceSources[family] || null });
    }
  } catch { /* document.fonts unavailable */ }

  // Structured data and meta --------------------------------------------------------------------------------------
  const trim = (v, depth = 0) => {
    if (typeof v === 'string') return cap(v, 500);
    if (Array.isArray(v)) return v.slice(0, 30).map((x) => trim(x, depth + 1));
    if (v && typeof v === 'object') { if (depth > 6) return null; const o = {}; for (const [k, x] of Object.entries(v).slice(0, 40)) o[k] = trim(x, depth + 1); return o; }
    return v;
  };
  const structured = [];
  for (const node of all('script[type="application/ld+json"]').slice(0, 20)) {
    try { structured.push(trim(JSON.parse(node.textContent))); } catch { /* invalid JSON-LD is skipped */ }
  }
  const metaContent = (sel) => { const el = document.querySelector(sel); return el ? cap((el.getAttribute('content') || '').trim(), 500) || null : null; };
  const linkHref = (sel) => { const el = document.querySelector(sel); return el && el.getAttribute('href') ? abs(el.getAttribute('href')) : null; };
  const meta = {
    lang: document.documentElement.getAttribute('lang') || null,
    title: cap(document.title || '', 300) || null,
    description: metaContent('meta[name="description"]'),
    theme_color: metaContent('meta[name="theme-color"]'),
    manifest: linkHref('link[rel="manifest"]'),
  };

  // Logo candidates ------------------------------------------------------------------------------------------------
  const logos = [];
  const headerEl = picked.header || document.querySelector('header');
  if (headerEl) {
    const img = ['img[class*="logo" i]', '[class*="logo" i] img', 'a[href="/"] img', 'h1 img', 'img'].map((s) => all(s, headerEl).filter(visible)[0]).find(Boolean);
    if (img && (img.currentSrc || img.src)) {
      const r = img.getBoundingClientRect();
      logos.push({ kind: 'header_img', src: abs(img.currentSrc || img.src), alt: cap(img.getAttribute('alt') || '', 200), natural_width: img.naturalWidth || null, natural_height: img.naturalHeight || null, display_width: Math.round(r.width), display_height: Math.round(r.height) });
    }
    const svg = ['[class*="logo" i] svg', 'a[href="/"] svg', 'h1 svg'].map((s) => all(s, headerEl).filter(visible)[0]).find(Boolean);
    if (svg) {
      const r = svg.getBoundingClientRect();
      const clone = svg.cloneNode(true);
      if (!clone.getAttribute('xmlns')) clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      const markup = clone.outerHTML;
      if (markup.length <= 200000) logos.push({ kind: 'header_svg', src: null, markup, alt: cap(svg.getAttribute('aria-label') || (svg.querySelector('title') && svg.querySelector('title').textContent) || '', 200), display_width: Math.round(r.width), display_height: Math.round(r.height) });
    }
  }
  const walkLd = (v, visit, depth = 0) => {
    if (!v || typeof v !== 'object' || depth > 6) return;
    if (Array.isArray(v)) { v.forEach((x) => walkLd(x, visit, depth + 1)); return; }
    visit(v);
    for (const x of Object.values(v)) walkLd(x, visit, depth + 1);
  };
  walkLd(structured, (node) => {
    const type = [].concat(node['@type'] || []).join(' ');
    if (!/Organization|Store|Brand|LocalBusiness|Corporation/i.test(type) || !node.logo) return;
    const src = typeof node.logo === 'string' ? node.logo : node.logo.url || node.logo.contentUrl;
    if (typeof src === 'string' && !logos.some((l) => l.kind === 'jsonld')) logos.push({ kind: 'jsonld', src: abs(src), alt: cap(String(node.name || ''), 200) });
  });
  const touch = linkHref('link[rel="apple-touch-icon"], link[rel="apple-touch-icon-precomposed"]');
  if (touch) logos.push({ kind: 'apple_touch_icon', src: touch, alt: '' });
  const og = metaContent('meta[property="og:image"], meta[property="og:image:secure_url"]');
  if (og) logos.push({ kind: 'og_image', src: abs(og), alt: '' });
  const icon = linkHref('link[rel~="icon"]');
  if (icon) logos.push({ kind: 'favicon', src: icon, alt: '' });

  // Platform signals (raw; the skill decides the platform) ----------------------------------------------------------
  const has = (pathExpr) => { try { return pathExpr.split('.').reduce((o, k) => (o === undefined || o === null ? undefined : o[k]), window) !== undefined; } catch { return false; } };
  const globals = ['Shopify', 'Shopify.theme', 'Shopify.shop', 'ShopifyAnalytics', 'wc_add_to_cart_params', 'woocommerce_params', 'wc_cart_fragments_params', 'wp', 'wpApiSettings',
    'BCData', 'Squarespace', 'Static.SQUARESPACE_CONTEXT', 'wixBiSession', 'Ecwid', 'Webflow', 'prestashop', 'Mage', 'checkout.magento', '__NEXT_DATA__', '__NUXT__', '___gatsby',
    'Shopware', 'klaviyo', '_klOnsite', 'omnisend', 'mailchimp', '__attentive', 'dataLayer'].filter(has);
  const hosts = (sel, attr) => [...new Set(all(sel).map((el) => { try { return new URL(el.getAttribute(attr), document.baseURI).host; } catch { return null; } }).filter(Boolean))].slice(0, 40);
  let shopifyTheme = null;
  try {
    const th = window.Shopify && window.Shopify.theme;
    if (th && typeof th === 'object') shopifyTheme = { name: cap(String(th.name || ''), 80), schema_name: cap(String(th.schema_name || ''), 80), schema_version: cap(String(th.schema_version || ''), 40) };
  } catch { /* ignore */ }
  const footerText = (picked.footer && picked.footer.innerText) || '';
  const credit = /powered by\s+(Shopify|WooCommerce|WordPress|BigCommerce|Squarespace|Wix|Magento|Adobe Commerce|PrestaShop|Webflow|Shopware|Ecwid|Square)/i.exec(footerText);
  const signals = {
    generator: metaContent('meta[name="generator"]'),
    globals,
    shopify_theme: shopifyTheme,
    script_hosts: hosts('script[src]', 'src'),
    stylesheet_hosts: hosts('link[rel="stylesheet"][href]', 'href'),
    html_classes: [...document.documentElement.classList].slice(0, 20),
    body_classes: document.body ? [...document.body.classList].slice(0, 20) : [],
    shopify_section_count: all('[id^="shopify-section"]').length,
    cart_add_form: all('form[action*="/cart/add"]').length > 0,
    wp_api_link: all('link[rel="https://api.w.org/"]').length > 0,
    wp_content_assets: all('link[href*="/wp-content/"], script[src*="/wp-content/"]').length,
    footer_credit: credit ? credit[1] : null,
    custom_property_families: {
      shopify_color: [...names].filter((n) => /^--color-(base-|button|foreground|background)/.test(n)).length,
      shopify_font: [...names].filter((n) => /^--font-(heading|body)-/.test(n)).length,
      wordpress_preset: [...names].filter((n) => n.startsWith('--wp--preset--')).length,
    },
  };

  // Element screenshots: tag the elements the caller should capture --------------------------------------------------
  const hero = ['.hero', '.banner', '[class*="hero" i]', '[id*="hero" i]', 'main > section:first-of-type', 'main > div:first-of-type'].map((s) => all(s).filter(visible).find((el) => el.getBoundingClientRect().height >= 120 && !el.closest(chrome))).find(Boolean);
  const shots = { header: picked.header, hero, product_card: picked.product_card, primary_button: picked.primary_button, footer: picked.footer };
  const tagged = [];
  for (const [name, el] of Object.entries(shots)) {
    if (!el) continue;
    el.setAttribute('data-ek-shot', name);
    tagged.push(name);
  }

  // Links for page selection (same origin only), and visible text ---------------------------------------------------
  const links = [];
  const seenLinks = new Set();
  for (const a of all('a[href]')) {
    const href = abs(a.getAttribute('href'));
    if (!href || !/^https?:/.test(href)) continue;
    const u = new URL(href);
    if (u.origin !== location.origin) continue;
    u.hash = '';
    if (seenLinks.has(u.href) || links.length >= 400) continue;
    seenLinks.add(u.href);
    links.push({ href: u.href, text: cap((a.innerText || a.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' '), 60), area: a.closest('footer, [role="contentinfo"]') ? 'footer' : a.closest('header, nav, [role="banner"]') ? 'header' : 'main' });
  }
  const text = document.body ? document.body.innerText : '';
  const challenge = /just a moment|attention required|access denied|are you a robot|verify you are human|checking your browser|security check|captcha/i.test(`${document.title} ${text.slice(0, 600)}`)
    && (text.length < 1500 || all('[class*="challenge" i], [id*="challenge" i], [class*="captcha" i], iframe[src*="captcha" i]').length > 0);

  return { roles: roleRecords, customProperties, fonts, structured, meta, logos, signals, tagged, links, text, challenge };
}
