/** Targeted composition, tenant boundary and portable Tailwind export checks. */
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';import {join} from 'node:path';import assert from 'node:assert/strict';
const root=new URL('../',import.meta.url),base=process.env.SS_PREVIEW_URL||'http://127.0.0.1:4173';
const c=JSON.parse(await readFile(new URL('design-system.catalog.json',root)));
const browser=await chromium.launch({headless:true,executablePath:process.env.SS_BROWSER||'/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'});
const context=await browser.newContext();const page=await context.newPage(),results={date:new Date().toISOString(),result:'PASS',purchaseCases:0,tenantChecks:0,exportChecks:0};
try{
 for(const id of ['purchase-panel','product-page'])for(const brand of ['agency-default','editorial'])for(const mode of ['light','dark'])for(const width of [1280,320]){
  await page.setViewportSize({width,height:1000});await page.goto(base+'/'+c.entries.find(e=>e.id===id).html);
  await page.evaluate(({brand,mode})=>{document.documentElement.dataset.brand=brand;document.documentElement.dataset.mode=mode;},{brand,mode});
  const purchase=page.locator('[data-purchase-demo]');await purchase.locator('[value="large"]').check();await purchase.locator('#qty').fill('3');await purchase.getByRole('button',{name:'Add to cart',exact:true}).click();
  assert.match(await purchase.locator('[data-purchase-status]').textContent(),/Preview only: 3 × large/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  if(width===320){await page.screenshot({path:new URL('previews/qa/'+id+'-mobile.png',root).pathname,fullPage:true});}
  results.purchaseCases++;
 }
 const tmp=await mkdtemp(join(tmpdir(),'ss-commerce-'));
 try{
  const css=join(tmp,'cedar.css');execFileSync('python3',['tools/tenant_theme.py','--config','projects/examples/cedar-tenant.json','--out',css],{cwd:root});
  await page.goto(base+'/'+c.entries.find(e=>e.id==='button').html);await page.addStyleTag({content:await readFile(css,'utf8')});
  for(const [tenant,radius]of [['cedar','6px'],['willow','8px']]){
   await page.evaluate(tenant=>{Object.assign(document.documentElement.dataset,{ssTenant:tenant,brand:'agency-default',mode:'light',density:'comfortable'});},tenant);
   assert.equal(await page.locator('.ss-button').first().evaluate(el=>getComputedStyle(el).borderRadius),radius);results.tenantChecks++;
  }
  const out=join(tmp,'export');execFileSync('python3',['tools/export.py','--manifest','projects/_template/client-project.manifest.json','--out',out],{cwd:root});
  assert.doesNotMatch(await readFile(join(out,'css/system.css'),'utf8'),/@apply/);results.exportChecks++;
  const source=await readFile(join(out,'css/source.tailwind.css'),'utf8');assert.doesNotMatch(source,/\/Users\//);assert.match(source,/@apply/);results.exportChecks++;
 }finally{await rm(tmp,{recursive:true,force:true});}
 await page.goto(base+'/previews/');await page.waitForFunction(()=>document.querySelectorAll('#catalog-list button').length>0);
 assert.equal(await page.locator('#catalog-list button').count(),c.profiles.ecommerce.resolved.length);await page.locator('#catalog-scope').selectOption('all');assert.equal(await page.locator('#catalog-list button').count(),c.entries.length);
 // Scan the newly added trust references at a stable default theme.
 for(const id of ['delivery-promise','order-status']){
  await page.goto(base+'/'+c.entries.find(e=>e.id===id).html);const scan=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag22aa']).analyze();assert.equal(scan.violations.length,0);
 }
}catch(error){results.result='FAIL';results.error=String(error);process.exitCode=1;}finally{await browser.close();await writeFile(new URL('previews/qa/commerce-results.json',root),JSON.stringify(results,null,2)+'\n');console.log(JSON.stringify(results,null,2));}
