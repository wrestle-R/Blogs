import assert from 'node:assert/strict';
import {before,after,test} from 'node:test';
import {chromium} from 'playwright';
import {startSite} from './static-server.mjs';
let browser,site;
before(async()=>{site=await startSite();browser=await chromium.launch()});
after(async()=>{await browser?.close();await site?.close()});
async function holdModules(page){
 let release;const held=new Promise(resolve=>{release=resolve});
 await page.route('**/_astro/*.js',async route=>{await held;await route.continue().catch(()=>{})});
 return release;
}
const visibility=page=>page.locator('.endurance-definition').evaluate(n=>getComputedStyle(n).visibility);
for(const width of [390,1440])for(const colorScheme of ['light','dark']){
 test(`${width} ${colorScheme}: no flash on cold load or reload`,async()=>{
  const context=await browser.newContext({viewport:{width,height:900},colorScheme});const page=await context.newPage();
  let release=await holdModules(page);
  try{
   await page.goto(site.base,{waitUntil:'commit'});await page.waitForSelector('.endurance-definition',{state:'attached'});
   assert.equal(await visibility(page),'hidden','static blog must stay hidden until the intro covers it');
   release();await page.waitForSelector('[data-journal-intro]:not([hidden])');
   assert.equal(await visibility(page),'hidden');
   await page.waitForSelector('[data-journal-intro]:not([hidden])',{state:'detached'});
   assert.equal(await visibility(page),'visible');
   await page.unroute('**/_astro/*.js');release=await holdModules(page);
   await page.reload({waitUntil:'commit'});await page.waitForSelector('.endurance-definition',{state:'attached'});
   assert.equal(await visibility(page),'hidden');release();
   await page.waitForSelector('[data-journal-intro]:not([hidden])');await page.keyboard.press('Escape');
   await page.waitForSelector('[data-journal-intro]:not([hidden])',{state:'detached'});
   const timeOrigin=await page.evaluate(()=>performance.timeOrigin);
   await page.locator('.journal-section-heading a[href="/blog"]').click();await page.waitForURL('**/blog');
   await page.locator('.journal-mark').click();await page.waitForURL(site.base+'/');
   await page.waitForSelector('.endurance-definition');
   assert.equal(await page.evaluate(()=>performance.timeOrigin),timeOrigin);
   assert.equal(await page.locator('[data-journal-intro]:not([hidden])').count(),0);
   assert.equal(await visibility(page),'visible');
  }finally{release();await context.close()}
 });
}
test('a background arrival waits for visibility',async()=>{
 const context=await browser.newContext();
 await context.addInitScript(()=>{window.testTabHidden=true;Object.defineProperty(document,'hidden',{get:()=>window.testTabHidden})});
 try{
  const page=await context.newPage();await page.goto(site.base,{waitUntil:'domcontentloaded'});await page.waitForTimeout(3400);
  assert.equal(await visibility(page),'hidden','a background tab must not consume the intro');
  await page.evaluate(()=>{window.testTabHidden=false;document.dispatchEvent(new Event('visibilitychange'))});
  await page.waitForSelector('[data-journal-intro]:not([hidden])');
  assert.equal(await page.locator('[data-journal-intro]').getAttribute('data-phase'),'name');
  await page.waitForSelector('[data-journal-intro]:not([hidden])',{state:'detached'});
  assert.equal(await visibility(page),'visible');
 }finally{await context.close()}
});
for(const mode of ['reduce','no-js','failed-module'])test(`${mode} keeps the static blog readable`,async()=>{
 const context=await browser.newContext({reducedMotion:mode==='reduce'?'reduce':'no-preference',javaScriptEnabled:mode!=='no-js'});
 try{
  const page=await context.newPage();if(mode==='failed-module')await page.route('**/_astro/*.js',route=>route.abort());
  await page.goto(site.base,{waitUntil:'domcontentloaded'});await page.waitForSelector('.endurance-definition');
  assert.equal(await visibility(page),'visible');
 }finally{await context.close()}
});
