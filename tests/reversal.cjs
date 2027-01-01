'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {execFileSync} = require('node:child_process');
const browsers = require('playwright-core');
const url = pathToFileURL(path.resolve('Reversal.html')).href;
async function run(name) {
  const browser = await browsers[name].launch();
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => {if (/^https?:/.test(r.url())) errors.push(r.url())});
    await page.goto(url);
    for(const width of [1280,780,360]) {
      await page.setViewportSize({width,height:960});
      for(let step=0;step<3;step++) {
        const button = page.locator('button').nth(step);
        await button.focus();
        await button.press('Enter');
        const result = await page.evaluate(() => ({
          spec: decodeURIComponent(document.querySelector('a').href.split(',')[1]),
          overflow:document.documentElement.scrollWidth>innerWidth,
          title:document.querySelector('svg title').textContent,
          selected:[...document.querySelectorAll('button')].map(b=>b.getAttribute('aria-pressed'))
        }));
        const spec = JSON.parse(result.spec);
        assert.equal(spec.width,width===1280?1040:width===780?660:360);
        assert.equal(result.overflow,false);
        assert.equal(result.title,spec.title);
        assert.equal(result.selected[step],'true');
        assert.equal(spec.layers.length,step?2:1);
        assert.equal(Boolean(spec.facet?.length),step===2);
        execFileSync('build/chartur',['render','-'],{input:result.spec});
        if(name==='chromium' && step===2) await page.screenshot({path:'build/reversal-'+width+'.png',fullPage:true});
      }
    }
    assert.deepEqual(errors,[]);
    console.log(name, 'reversal story passed, including exported recipes');
  } finally {await browser.close()}
}
(async()=>{for(const name of ['chromium','firefox','webkit']) await run(name)})().catch(e=>{console.error(e);process.exitCode=1});
