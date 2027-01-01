'use strict';

const {pathToFileURL} = require('node:url');
const path = require('node:path');
const assert = require('node:assert/strict');
const browsers = require('playwright-core');
const spec = require('../web/grammar-examples.json')[1];

async function test(name) {
  const b = await browsers[name].launch();
  try {
    const page = await b.newPage({viewport:{width:1440,height:940}});
    const errors = [];
    page.on('pageerror', e=>errors.push(e.message));
    page.on('request', r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
    page.on('console', e=>{if(e.type()==='error')errors.push(e.text())});
    page.setDefaultTimeout(5000);
    await page.goto(pathToFileURL(path.resolve(__dirname,'../Chartur.html')).href);
    const first = await page.locator('#chart svg').innerHTML();
    await page.click('#openGrammar');
    const f = page.frameLocator('#grammarFrame');
    await f.locator('#chart svg').waitFor();
    if (name==='chromium') await page.screenshot({path:'build/grammar-embedded.png'});
    await f.locator('#toStudio').click();
    await page.locator('#grammarDialog').waitFor({state:'hidden'});
    assert.equal(first,await page.locator('#chart svg').innerHTML());
    await page.click("#asLayers");
    await f.locator("#chart [data-recipe=difference]").waitFor();
    await f.locator("#toStudio").click();
    await page.locator("#grammarDialog").waitFor({state:"hidden"});
    await page.setInputFiles('#file',{name:'layered.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(spec))});
    await f.locator('#chart [data-panel="3"]').waitFor();
    await page.setViewportSize({width:320,height:680});
    await f.locator('#toStudio').click();
    await page.locator('#grammarDialog').waitFor({state:'hidden'});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.click('#openGrammar');
    await f.locator('#chart [data-panel="3"]').waitFor();
    assert.deepEqual(errors,[]);
    console.log(name,'embedded editor, import and draft restoration passed');
  } finally {await b.close()}
}
(async()=>{for(const n of ['chromium','firefox','webkit'])await test(n)})().catch(e=>{console.error(e);process.exitCode=1});
