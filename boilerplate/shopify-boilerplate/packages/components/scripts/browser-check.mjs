/** Run against the isolated fixture preview; PLAYWRIGHT_MODULE can point to a temporary install. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const platform = process.env.UI_PLATFORM || 'shopify';
const url = process.env.UI_PREVIEW_URL || (platform === 'wordpress' ? 'http://127.0.0.1:4177/wordpress-preview.html' : 'http://127.0.0.1:4176');
const out = resolve(process.env.UI_ARTIFACTS || 'artifacts/design-verification');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}) });
const page = await browser.newPage();
const errors = [];page.on('pageerror', error => errors.push(error.message));
let checks = 0;
const check = (value, message) => { assert(value, message); checks++; };
const computed = (selector, property) => page.locator(selector).first().evaluate((node, prop) => getComputedStyle(node)[prop], property);
try {
  await page.goto(url);await page.locator(platform === 'shopify' ? '[data-slot="hero"]' : '.agency-ui-hero').first().waitFor();
  const hero = platform === 'shopify' ? '[data-slot="hero"]' : '.hero-case .agency-ui-hero';
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const layout of ['split', 'centered', 'overlay', 'minimal', 'compact']) {
      if (platform === 'shopify') await page.getByLabel('Layout', {exact:true}).selectOption(layout);
      else await page.locator('#layout').selectOption(layout);
      const target = platform === 'shopify' ? page.locator(hero) : page.locator(`.hero-case[data-case="${layout}"] .agency-ui-hero`);
      const box = await target.boundingBox();check(box && box.width > 0 && box.width <= width, `${platform} ${layout} at ${width}: invalid hero geometry`);
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${platform} ${layout} at ${width}: horizontal overflow`);
    }
    await page.screenshot({path:resolve(out,`${platform}-${width}.png`),fullPage:true});
  }
  const title = platform === 'shopify' ? '[data-slot="hero-title"]' : '.hero-case[data-case="compact"] .agency-ui-hero__title';
  if (platform === 'shopify') await page.getByLabel('Layout', {exact:true}).selectOption('compact');
  for (const [theme,size,weight] of [['editorial','42px','400'],['expressive','36px','700']]) {
    await page.getByLabel('Theme', {exact:true}).selectOption(theme);
    check(await computed(title,'fontSize') === size, `${platform} ${theme}: title size token ignored`);
    check(Math.abs(parseFloat(await computed(title,'lineHeight')) - parseFloat(size)*1.05) < 1, `${platform} ${theme}: title leading overridden by size utility`);
    check(await computed(title,'fontWeight') === weight, `${platform} ${theme}: title weight token ignored`);
  }
  if (platform === 'shopify') {
    await page.getByLabel('Theme', {exact:true}).selectOption('editorial');
    check(await computed('#preview-action','paddingLeft') === '32px', 'Button spacing override ignored');
    const mediaFill = await page.locator('[data-slot="hero-media"] img').evaluate(n => Math.abs(n.getBoundingClientRect().height - n.closest('[data-slot="hero-media"]').getBoundingClientRect().height) < 1);
    check(mediaFill, 'Hero image fails to fill reserved media geometry');
    await page.getByLabel('Show media', {exact:true}).uncheck();
    check(await page.locator('[data-slot="hero-media"]').count() === 0, 'Hero renders absent media');
    await page.getByLabel('Grid state', {exact:true}).selectOption('loading');
    check(await page.locator('[data-slot="product-grid-skeleton"]').count() === 3, 'Loading skeleton count incorrect');
    check(await page.locator('[data-slot="product-grid"][aria-busy="true"]').count() === 1, 'Loading announcement missing');
    await page.getByLabel('Grid state', {exact:true}).selectOption('error');
    check(await page.locator('[data-slot="product-grid-error"]').isVisible(), 'Error state missing');
    await page.getByRole('button', {name:'Retry request'}).click();
    await page.locator('[data-slot="product-grid-section"][data-state="ready"]').waitFor();checks++;
    await page.getByLabel('Grid state', {exact:true}).selectOption('empty');
    check(await page.getByText('No products match', {exact:true}).isVisible(), 'Empty state missing');
    await page.getByLabel('Grid state', {exact:true}).selectOption('sold-out');
    check(await page.getByRole('button', {name:'Unavailable',exact:true}).isDisabled(), 'Sold-out action remains enabled');
    await page.getByLabel('Grid state', {exact:true}).selectOption('ready');
    await page.getByRole('button', {name:'Add sample',exact:true}).click();
    check(await page.getByText('Sample selection recorded locally', {exact:true}).isVisible(), 'Fixture selection feedback missing');
    check(await page.getByRole('button',{name:'Disabled example',exact:true}).isDisabled(), 'Disabled button remains enabled');
    for (const slot of ['collection-grid', 'editorial-story', 'logo-cloud', 'marquee', 'newsletter', 'product-comparison', 'product-detail', 'product-spotlight', 'promo-showcase', 'purchase-options', 'reviews-section']) {
      check(await page.locator(`[data-slot="${slot}"]`).count() >= 1, `Missing expanded pattern: ${slot}`);
    }
    const marquee = page.locator('[data-slot="marquee"]').first();
    const marqueeToggle = marquee.locator('[data-slot="marquee-toggle"]');
    check(await marqueeToggle.getAttribute('aria-label') === 'Resume animation', 'Motion fixture must begin paused');
    await marqueeToggle.click();
    check(await marquee.getAttribute('data-state') === 'running', 'Marquee did not resume');
    await marqueeToggle.click();
    check(await marquee.getAttribute('data-state') === 'paused', 'Marquee did not pause');
  } else {
    check(await page.locator('#loading-grid [aria-busy="true"]').count() >= 1, 'Native loading state missing');
    check(await page.locator('#loading-grid .agency-ui-skeleton').count() === 3, 'Native skeleton count incorrect');
    check(await page.locator('#empty-grid .agency-ui-empty-state').count() === 1, 'Native empty state missing');
    check(await page.locator('#error-grid .agency-ui-alert').count() === 1 && await page.locator('#error-grid .agency-ui-empty-state').count() === 0, 'Native error confused with empty');
    check(await page.getByRole('button',{name:'Disabled example',exact:true}).isDisabled(), 'Native disabled button enabled');
    await page.locator('#faq-fixture summary').focus();await page.keyboard.press('Enter');
    check(await page.locator('#faq-fixture details').getAttribute('open') !== null, 'Keyboard disclosure did not open');
    for (const id of ['cluster','collection-grid','container','faq','feature-grid','form-validation','grid','hero','newsletter','pricing-comparison','promo-banner','section','sidebar','stack','testimonial','trust-signals']) {
      const gap = ['cluster','container','grid','section','sidebar','stack'].includes(id);
      const name = `--agency-ui-${id}-${gap?'gap':'padding'}`;
      const value = await page.locator(`.hook-case[data-component="${id}"] > .agency-ui-${id}`).evaluate((node,{name,gap}) => {
        const before = node.style.getPropertyValue(name);node.style.setProperty(name,'41px');
        const result = getComputedStyle(node)[gap?'gap':'paddingTop'];
        if(before)node.style.setProperty(name,before);else node.style.removeProperty(name);
        return result;
      },{name,gap});
      check(value === '41px', `${id} token hook has no visual consumer (${value})`);
    }
  }
  const focus = platform === 'shopify' ? page.locator('#preview-action') : page.getByRole('button',{name:'Keyboard focus example',exact:true});
  await focus.focus();await page.keyboard.press('Shift+Tab');await page.keyboard.press('Tab');
  check(await focus.evaluate(n=>n.matches(':focus-visible') && getComputedStyle(n).outlineStyle !== 'none'), 'Visible keyboard focus missing');
  await page.emulateMedia({reducedMotion:'reduce'});
  if(platform==='shopify')await page.getByLabel('Grid state', {exact:true}).selectOption('loading');
  const skeleton = platform === 'shopify' ? '[data-slot="skeleton"]' : '#loading-grid .agency-ui-skeleton__media';
  check(await page.locator(skeleton).first().evaluate(n=>getComputedStyle(n).animationName==='none'||parseFloat(getComputedStyle(n).animationDuration)<=0.01), 'Reduced motion not respected');
  check(errors.length===0, `Browser errors: ${errors.join('; ')}`);
  const result={platform,url,outcome:'passed',checks,widths:[320,768,1440],scope:'Local component fixtures and production renderers; no live store/payment acceptance',recorded_at:new Date().toISOString()};
  await writeFile(resolve(out,`${platform}-browser-results.json`),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
} finally { await browser.close(); }
