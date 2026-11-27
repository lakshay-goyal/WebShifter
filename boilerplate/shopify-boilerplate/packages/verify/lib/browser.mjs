// Real-browser page capture shared by capture, reference-diff and starter-similarity.
// SYNC: identical in shopify-boilerplate and wordpress-boilerplate.
import { readFileSync } from 'node:fs';
import path from 'node:path';

/** DOM section sequence: the page's top-level composition, used to detect an unchanged starter layout. */
export const SECTION_SEQUENCE = `(() => {
  const root = document.querySelector('main') || document.body;
  const label = (el) => {
    const named = el.getAttribute('data-section') || el.getAttribute('data-component') || el.getAttribute('data-block') || el.id;
    const cls = [...el.classList].filter((c) => !/^(js-|is-|has-)|[0-9]{3,}|__/.test(c)).slice(0, 2).join('.');
    return [el.tagName.toLowerCase(), named || cls || el.getAttribute('role') || ''].join(':');
  };
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 8; };
  const top = [...root.children].filter(visible);
  const flat = top.length === 1 && top[0].children.length > 2 ? [...top[0].children].filter(visible) : top;
  const chrome = [document.querySelector('header'), document.querySelector('footer')].filter(Boolean).map((el) => 'chrome-' + label(el));
  return [...chrome, ...flat.map(label)];
})()`;

export function observerSource(root) {
  return readFileSync(path.join(root, '.agents/harness/browser_observer.js'), 'utf8') + '\n;observeQualityPage();';
}

/** Let lazy media load and fonts settle so the screenshot shows the real page, not placeholders. */
export async function settle(page) {
  await page.evaluate(async () => {
    const step = Math.max(200, Math.floor(innerHeight * 0.8));
    for (let y = 0; y < document.documentElement.scrollHeight && y < 40000; y += step) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); }
    scrollTo(0, 0);
    await document.fonts?.ready;
    await Promise.all([...document.images].filter((img) => !img.complete).map((img) => new Promise((r) => { img.onload = img.onerror = r; setTimeout(r, 4000); })));
  });
  await page.waitForTimeout(250);
}

const visibleFirst = async (page, selectors) => {
  for (const selector of selectors) {
    const loc = page.locator(selector).filter({ visible: true }).first();
    if (await loc.count()) return loc;
  }
  return null;
};

/** Run declarative recipe steps: {goto}|{click}|{fill:[sel,text]}|{press}|{wait}|{select:[sel,value]}. */
export async function runSteps(page, base, steps = []) {
  for (const step of steps) {
    if (step.goto) await page.goto(new URL(step.goto, base).href, { waitUntil: 'networkidle' });
    else if (step.click) await page.locator(step.click).first().click();
    else if (step.fill) await page.locator(step.fill[0]).first().fill(step.fill[1]);
    else if (step.select) await page.locator(step.select[0]).first().selectOption(step.select[1]);
    else if (step.press) await page.keyboard.press(step.press);
    else if (step.wait) await page.locator(step.wait).first().waitFor({ state: 'visible', timeout: 15000 });
    else throw new Error('unknown capture step: ' + JSON.stringify(step));
  }
}

/** Built-in state verifications; anything else needs a recipe with an `expect`. */
export async function applyState(page, base, state, recipe = {}) {
  const say = [];
  if (recipe.steps) { await runSteps(page, base, recipe.steps); say.push('ran recipe steps ' + JSON.stringify(recipe.steps)); }
  if (state === 'focus' && !recipe.steps) {
    for (let i = 0; i < 3; i += 1) await page.keyboard.press('Tab');
    say.push('pressed Tab x3');
  }
  if (state === 'menu_open' && !recipe.steps) {
    const toggle = await visibleFirst(page, ['[data-quality-action="menu"]', 'button[aria-controls][aria-expanded="false"]', 'button[aria-label*="menu" i]']);
    if (!toggle) return { ok: false, action: 'look for a menu toggle', observed: 'no visible menu toggle ([data-quality-action="menu"] or aria-expanded button)' };
    await toggle.click(); say.push('clicked menu toggle');
    const expanded = await toggle.getAttribute('aria-expanded');
    if (expanded !== null && expanded !== 'true') return { ok: false, action: say.join('; '), observed: 'menu toggle did not report aria-expanded=true' };
  }
  if (state === 'cart_filled' && !recipe.steps) {
    const add = await visibleFirst(page, ['[data-quality-action="add-to-cart"]', 'button[name="add"]', 'button:has-text("Add to cart")', 'button:has-text("Add to bag")']);
    if (!add) return { ok: false, action: 'look for add-to-cart', observed: 'no visible add-to-cart control on ' + page.url() };
    await add.click(); await page.waitForTimeout(1200); say.push('clicked add to cart');
    if (recipe.cart_url) { await page.goto(new URL(recipe.cart_url, base).href, { waitUntil: 'networkidle' }); say.push('opened ' + recipe.cart_url); }
  }
  await page.waitForTimeout(300);
  const observed = await page.evaluate(() => {
    const a = document.activeElement; const s = a && a !== document.body ? getComputedStyle(a) : null;
    return { active: a && a !== document.body ? a.tagName.toLowerCase() + (a.id ? '#' + a.id : '') : null, focusRing: s ? (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none' : false, url: location.href };
  });
  if (state === 'focus' && !(observed.active && observed.focusRing)) return { ok: false, action: say.join('; '), observed: 'no focused element with a visible focus indicator: ' + JSON.stringify(observed) };
  if (recipe.expect) {
    const { selector, text } = recipe.expect;
    const loc = selector ? page.locator(selector).filter({ visible: true }).first() : page.getByText(text).first();
    const found = (await loc.count()) > 0 && (!text || (await loc.innerText()).toLowerCase().includes(String(text).toLowerCase()));
    if (!found) return { ok: false, action: say.join('; ') || 'loaded page', observed: 'expected ' + JSON.stringify(recipe.expect) + ' not visible at ' + observed.url };
    say.push('verified ' + JSON.stringify(recipe.expect));
  } else if (!['default', 'focus', 'menu_open', 'cart_filled', 'cart_empty'].includes(state)) {
    return { ok: false, action: 'none', observed: `state "${state}" needs a recipe with steps and an expect in context/design/capture-recipes.json` };
  }
  return { ok: true, action: say.join('; ') || 'loaded page', observed: 'observed ' + JSON.stringify(observed) };
}
