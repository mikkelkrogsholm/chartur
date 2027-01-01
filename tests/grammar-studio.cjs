'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const {resolve} = require('node:path');
const {pathToFileURL} = require('node:url');
const browsers = require('playwright-core');
const examples = require('../web/grammar-examples.json');
const {createEngine} = require('../engine.cjs');
const render = createEngine(fs.readFileSync(resolve(__dirname,'../build/chartur.wasm')));
const url = pathToFileURL(resolve(__dirname,'../Grammar.html')).href;
const args = process.argv.slice(2);
const targets = args.filter(a => ['chromium','firefox','webkit'].includes(a));

async function download(page,id,suffix) {
  const [file]=await Promise.all([page.waitForEvent('download'),page.click('#'+id)]);
  assert.ok(file.suggestedFilename().endsWith(suffix));
  return fs.readFileSync(await file.path(),'utf8');
}
async function screenshot(page,target,name) {
  if(args.includes('--screenshots')) await page.screenshot({path:resolve(__dirname,'../build/grammar-'+target+'-'+name+'.png')});
}
async function dimensions(page) {
  const {w,d,ratio,canvas}=await page.evaluate(()=>{
    const svg=document.querySelector('#chart svg').getBoundingClientRect();
    const box=document.querySelector('#canvas').getBoundingClientRect();
    return {w:document.body.scrollWidth,d:innerWidth,ratio:svg.width/svg.height,canvas:svg.width<=box.width+1&&svg.height<=box.height+1};
  });
  assert.ok(w<=d,'Page overflows at '+d);
  assert.ok(ratio>1&&ratio<2&&canvas,'Preview exceeds the stage at '+d);
}
async function run(name) {
  const browser=await browsers[name].launch();
  try {
    const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
    page.setDefaultTimeout(12000);
    const errors=[],network=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.on('request',req=>{if(/^https?:/.test(req.url())) network.push(req.url())});
    await page.route(/^https?:/i,route=>route.abort());
    await page.goto(url);
    const count=sel=>page.locator(sel).count();
    const mode=k=>page.click('[data-panel='+k+']');
    const chartTitle=()=>page.locator('#chart svg>title').textContent();
    const pick=i=>page.locator('.example').nth(i).click();
    assert.equal(await count('.sample svg'),examples.length);
    assert.ok(await page.evaluate(()=>new Set(Array.from(document.querySelectorAll(".example"),e=>e.offsetTop)).size===1),"Desktop examples should share a row");
    assert.equal(await page.isVisible('#toStudio'),false);
    assert.equal(await chartTitle(),examples[0].title);
    await screenshot(page,name,'desktop');
    for (const [i,spec] of examples.entries()) {
      await pick(i);
      assert.equal(await chartTitle(),spec.title);
      assert.equal(await count('#stack .layer'),spec.layers.length);
      assert.equal(await count('#chart [data-panel]'),spec.facet?new Set(spec.facet).size:1);
      const visible=await page.locator('#chart svg').getAttribute('viewBox');
      assert.equal(visible,'0 0 '+spec.width+' '+spec.height);
      assert.ok(await page.isHidden('#problem'));
      assert.ok(await page.isHidden('#warnings'));
      await dimensions(page);
      if(spec.recipe) assert.equal(await page.inputValue('[aria-label="Base recipe"]'),spec.recipe);
      if(spec.facet) await screenshot(page,name,'facets');
      const {svg,report}=render(spec);
      assert.ok(await page.evaluate(text=>{
        const root=new DOMParser().parseFromString(text,'image/svg+xml').documentElement;
        return document.querySelector('#chart svg').isEqualNode(root);
      },svg),'Browser chart differs from engine');
      // Keep within Chromium's multi-download burst limit.
      if([1,6].includes(i)) {
        assert.equal(await download(page,'saveSVG','.svg'),svg);
        assert.deepEqual(JSON.parse(await download(page,'saveJSON','.json')),spec);
        assert.equal(await download(page,'saveHTML','.html'),render(spec,'','html').html);
        await mode('inspect');
        assert.deepEqual(JSON.parse(await download(page,'saveReport','-report.json')),report);
        assert.deepEqual(JSON.parse(await page.textContent('#report')),report);
        await mode('layers');
      }
    }
    await pick(2);
    await page.click('.toggle');
    const size='[aria-label="Point area"]';
    const radii=()=>page.locator('#chart [data-layer="0"] circle').evaluateAll(nodes=>new Set(nodes.map(n=>n.getAttribute('r'))).size);
    assert.equal(await page.inputValue(size),'Daily trips');
    assert.ok(await radii()>1);
    await screenshot(page,name,'size');
    await page.selectOption(size,'');
    assert.equal(await radii(),1);
    await page.selectOption(size,'Daily trips');
    assert.ok(await radii()>1);
    await page.click('#add');
    await page.selectOption('[aria-label=Mark]','point');
    assert.deepEqual(await page.locator(size+' option').evaluateAll(opts=>opts.map(o=>o.value)),['','Daily trips']);
    await page.selectOption(size,'Daily trips');
    await page.selectOption('[aria-label=Mark]','line');
    assert.equal(await count(size),0);
    await mode('json');
    assert.equal(JSON.parse(await page.inputValue('#source')).layers.at(-1).size,undefined);
    await mode('layers');
    await pick(0);
    await page.click('#expand');
    assert.ok(await page.isVisible('#full'));
    await page.click('#close');
    await page.click('#add');
    assert.equal(await count('.layer'),5);
    await page.selectOption('[aria-label=Mark]','rule');
    await page.fill('[aria-label=Value]','17');
    await page.locator('[aria-label=Value]').blur();
    assert.equal(await count('#chart [data-rule="4"]'),1);
    await page.click('[aria-label="Move layer 5 earlier"]');
    assert.equal(await count('#chart [data-rule="3"]'),1);
    await page.click('[aria-label="Remove layer 4"]');
    assert.equal(await count('.layer'),4);
    await page.click('#undo');
    assert.equal(await count('.layer'),5);
    await page.click('#redo');
    assert.equal(await count('.layer'),4);
    await page.click('.toggle');
    await page.selectOption('[aria-label=Statistic]','rolling');
    assert.equal(await page.inputValue('[aria-label=Window]'),'3');
    await mode('data');
    assert.equal(await count('#grid tbody tr'),14);
    await page.fill('[aria-label="Row 2 Highs"]','');
    await page.locator('[aria-label="Row 2 Highs"]').blur();
    assert.equal(await page.inputValue('[aria-label="Row 2 Highs"]'),'');
    await mode('json');
    const updated=JSON.parse(await page.inputValue('#source'));
    assert.equal(updated.series[0].values[1],null);
    assert.equal(updated.layers[0].stat,'rolling');
    assert.equal(await download(page,'saveSVG','.svg'),render(updated).svg);
    await page.fill('#source','{"type":"layers"}');
    await page.waitForSelector('#problem');
    assert.ok(await page.isDisabled('#saveSVG'));
    await page.click('#restore');
    assert.deepEqual(JSON.parse(await page.inputValue('#source')),updated);
    const spec={...examples[0],title:'A & B </title><script>window.injected = true</script>'};
    await page.fill('#source',JSON.stringify(spec));
    await page.waitForFunction(()=>!document.getElementById('saveSVG').disabled);
    assert.equal(await chartTitle(),spec.title);
    assert.ok(!await page.evaluate(()=>window.injected));
    assert.equal(await count('#chart script'),0);
    await page.click('#format');
    assert.ok((await page.inputValue('#source')).includes('\n'));
    await pick(0);
    await screenshot(page,name,'json');
    await mode('layers');
    const uploaded={type:'layers',recipe:'line',categories:['May','June'],series:[{name:'Traffic',values:[11,40]}],title:'Traffic'};
    await page.setInputFiles('#file',{name:'data.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(uploaded))});
    await page.waitForFunction(()=>document.querySelector('#chart svg>title').textContent==='Traffic');
    assert.equal(await count('.layer'),0);
    await page.click('#add');
    assert.equal(await count('.layer'),1);
    await pick(0);
    for(const [width,height] of [[1280,720],[1024,690],[860,680],[768,1024],[390,844],[320,568]]) {
      await page.setViewportSize({width,height});
      await dimensions(page);
      if(width===390) await screenshot(page,name,'mobile');
    }
    await mode('json');
    await dimensions(page);
    assert.deepEqual(network,[]);
    assert.deepEqual(errors,[]);
    console.log(name+': '+examples.length+' offline grammar examples, chart controls, data, JSON, exports, responsive layout passed');
  } finally {await browser.close()}
}
(async()=>{
  for(const name of targets.length?targets:['chromium','firefox','webkit']) await run(name);
})().catch(e=>{console.error(e);process.exitCode=1});
