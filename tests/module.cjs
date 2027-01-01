'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const {resolve} = require('node:path');
const {pathToFileURL} = require('node:url');
const {createEngine} = require('../engine.cjs');
const examples = [...require('../web/examples.json'), ...require('../web/grammar-examples.json')];
const file = resolve(__dirname,'../build/chartur.mjs');
const engine = createEngine(fs.readFileSync(resolve(__dirname,'../build/chartur.wasm')));
const csv = 'City;North;South\nÅrhus;2,5;12\nAalborg;;5';
const options = {title:'Cities',type:'bar',locale:'da'};

async function nodeTest() {
  const api = await import(pathToFileURL(file));
  assert.deepEqual(Object.keys(api).sort(),['fit','html','mount','render']);
  for (const chart of examples) {
    assert.deepEqual(api.render(chart),engine(chart));
    assert.deepEqual(api.fit(JSON.stringify(chart)),engine(chart,'','fit'));
    assert.equal(api.html(chart),engine(chart,'','html').html);
  }
  assert.deepEqual(api.render(options,csv),engine(options,csv));
  assert.deepEqual(api.fit(options,csv),engine(options,csv,'fit'));
  assert.equal(api.html(options,csv),engine(options,csv,'html').html);
  assert.throws(()=>api.mount(null,options),/HTML container/);
  assert.throws(()=>api.render({...examples[0],height:Infinity}),/Non-finite/);
  for (const method of [api.render,api.fit,api.html]) {
    assert.throws(()=>method('{"title":"duplicate","title":"field"}'),/Duplicate/);
    assert.throws(()=>method({},'city,x\nA,text'),/number/);
  }
  console.log('Node module matches the embedded engine on '+examples.length+' examples, CSV and invalid inputs.');
}

async function browserTest(name) {
  const browser = await require('playwright-core')[name].launch();
  try {
    const page = await browser.newPage();
    const requests = [], errors = [];
    page.on('pageerror', e => errors.push(e.message));
    // An in-memory same-origin server gives the module a real MIME type.
    await page.route('**/*', route => {
      const url = route.request().url();
      requests.push(url);
      if (url==='https://chartur.test/') return route.fulfill({contentType:'text/html',body:
        '<!doctype html><meta charset="utf-8"><div id="chart" style="width:640px;padding:8px">Fallback</div><script type="module">import * as chartur from "./chartur.mjs"; window.api=chartur</script>'});
      if (url==='https://chartur.test/chartur.mjs') return route.fulfill({contentType:'text/javascript',path:file});
      return route.abort();
    });
    await page.goto('https://chartur.test/');
    await page.waitForFunction(()=>window.api);
    const result = await page.evaluate(async ({chart,csv,options})=>{
      const {render,fit,html,mount} = window.api;
      const host = document.querySelector('#chart');
      const check = (v,reason) => { if (!v) throw Error(reason) };
      const fails = fn => { try { fn(); return false } catch { return true } };
      const wait = async predicate => {
        for (let i=0;i<100;i++) {
          if (predicate()) return;
          await new Promise(resolve=>requestAnimationFrame(resolve));
        }
        throw Error('Timed out waiting for layout');
      };
      check(fails(()=>mount(host,{})) && host.textContent==='Fallback','invalid mount replaced fallback');
      const original = JSON.stringify(chart);
      const handle = mount(host,chart);
      const svg = () => host.querySelector('svg');
      check(handle.report.width===640 && svg().clientWidth===640,'content width');
      check(JSON.stringify(chart)===original,'mutated input');
      const old = svg();
      check(fails(()=>handle.update('{"a":1,"a":2}')) && svg()===old,'failed update replaced chart');
      check(fails(()=>mount(host,{type:'unknown'})) && svg()===old,'failed remount replaced chart');
      chart.title = 'Uncommitted';
      host.style.width='380px';
      await wait(()=>handle.report.width===380);
      check(svg().getAttribute('aria-label')===JSON.parse(original).title,'input snapshot changed');
      host.style.width='280px';
      check(handle.resize().width===320 && svg().clientWidth===280,'narrow host');
      host.style.width='2600px';
      check(handle.resize().width===2400,'wide host');
      host.style.width='720px';
      check(handle.update(options,csv).missing===1,'CSV update');
      check(handle.report.width===720,'update width');
      const title = '<img src=x onerror=alert(1)> & "Ærø"';
      handle.update(JSON.stringify({...JSON.parse(original),title}));
      check(!host.querySelector('img') && svg().getAttribute('aria-label')===title,'unsafe text');
      const fixed = mount(host,options,{csv,responsive:false});
      check(fails(()=>handle.resize()) && fixed.report.width===960,'old observer survived remount');
      handle.destroy();
      check(svg() && host.querySelectorAll('svg').length===1,'stale destroy');
      fixed.destroy();
      fixed.destroy();
      check(!svg() && fails(()=>fixed.update(options,csv)),'destroy did not release chart');

      const crowded = {title:'Detailed chart for the overnight shifts at the main station',
        subtitle:'Signals by hour',source:'Illustrative data',note:'Test',xLabel:'Hour',yLabel:'Value',
        height:320,width:960,categories:['A','B'],
        series:Array.from({length:8},(_,i)=>({name:'Something'+i,values:[1+i,5+i]}))};
      host.style.width='960px';
      let failure;
      const live = mount(host,crowded,{onError:e=>{failure=e}});
      const previous = svg();
      host.style.width='320px';
      await wait(()=>failure);
      check(live.error===failure && previous===svg(),'resize error did not preserve chart');
      host.style.width='900px';
      await wait(()=>live.report.width===900 && live.error===null);
      host.remove();
      await wait(()=>fails(()=>live.resize()));
      check(!svg(),'detached container was not cleaned up');
      return {svg:render(options,csv).svg,fit:fit(options,csv),html:html(options,csv)};
    },{chart:examples[0],csv,options});
    assert.equal(result.svg,engine(options,csv).svg);
    assert.deepEqual(result.fit,engine(options,csv,'fit'));
    assert.equal(result.html,engine(options,csv,'html').html);
    assert.deepEqual(errors,[]);
    assert.deepEqual(requests,['https://chartur.test/','https://chartur.test/chartur.mjs']);
    console.log(name+': standalone imports, mounting, updates, resize recovery and cleanup passed');
  } finally { await browser.close() }
}

(async()=>{
  await nodeTest();
  const args = process.argv.slice(2);
  if (args.includes('--node')) return;
  for (const name of args.length?args:['chromium','firefox','webkit']) await browserTest(name);
})().catch(error=>{console.error(error);process.exitCode=1});
