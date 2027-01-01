'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const {resolve} = require('node:path');
const {createEngine} = require('../engine.cjs');
const engine = createEngine(fs.readFileSync(resolve(__dirname,'../build/chartur.wasm')));
const gallery = require('../web/grammar-examples.json');
const title = 'Året </caption><img src=x onerror=alert(1)> & "ø"';
const dates = {
  type:'layers',dateX:true,locale:'da',title,height:740,unit:' °C',
  facet:['A','B','A','B','A','B'],
  categories:['2024-02-28','2024-02-28','2024-02-29','2024-02-29','2024-03-10','2024-03-10'],
  series:[{name:'T',values:[1.5,6,0,9,null,3]}],
  layers:[{mark:'point',y:'T'},{mark:'line',y:'T',stat:'rolling',window:2,label:'Gns. <2>'}]
};
const csv = 'Place;Time;Reading\nA;2,5;12\nB;5;\nC;9;18';
const scatter = {type:'scatter',x:'Time',y:'Reading',xLabel:'Minutes',title:'Readings',unit:' kg'};

function checkBytes() {
  for (const spec of [...require('../web/examples.json'), ...gallery, dates]) {
    const {table,...output} = engine(spec,'','table');
    assert.deepEqual(output,engine(spec));
    assert.ok(table.startsWith('<details>') && table.endsWith('</details>'));
    assert.equal(table.match(/scope="row"/g).length,spec.categories.length);
    if (!spec.layers?.some(layer=>layer.stat && layer.stat!=='identity'))
      assert.ok(engine(spec,'','html').html.includes(table));
  }
  const {table,...output} = engine(scatter,csv,'table');
  assert.deepEqual(output,engine(scatter,csv));
  assert.match(table,/<td>2.5<\/td><td>12 kg<\/td>/);
  assert.equal(engine(gallery[3],'','table').table.match(/Four-week average/g).length,1);
  const band = {type:'layers',categories:['A','B','C'],series:[{name:'Lo',values:[1,3,5]},
    {name:'Hi',values:[3,7,null]}],layers:[{mark:'band',y:'Lo',y2:'Hi',stat:'rolling',window:2,label:'Range'}]};
  const interval = engine(band,'','table').table;
  assert.match(interval,/<th scope="col">Range · Lo<\/th><th scope="col">Range · Hi<\/th>/);
  assert.match(interval,/<td>3<\/td><td>7<\/td><td>2<\/td><td>5<\/td>/);
  assert.match(interval,/<td>5<\/td>(<td>Missing<\/td>){3}/);
  assert.throws(()=>engine({...dates,categories:[]},'','table'));
  // An output bigger than the initial buffer must still split at the SVG byte boundary.
  const large = {categories:Array(2500).fill('Å'),series:[{name:'x',values:Array(2500).fill(1)}]};
  assert.equal(engine(large,'','table').table.match(/scope="row"/g).length,2500);
}

async function browserTest(name) {
  const b = await require('playwright-core')[name].launch();
  try {
    const p = await b.newPage({viewport:{width:360,height:720}});
    p.setDefaultTimeout(6000);
    const errors = [];
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',r=>{
      const path = new URL(r.request().url()).pathname;
      if (path==='/') return r.fulfill({contentType:'text/html',body:`<!doctype html>
        <script src="/chartur.js"></script><div id="mount"></div><chartur-chart id="embed"></chartur-chart>
        <script type="module">import {mount} from './chartur.mjs'; window.mountChart=mount</script>`});
      if (path==='/missing') return r.fulfill({status:404,body:'Missing'});
      if (path==='/readings.csv') return r.fulfill({contentType:'text/csv',body:csv});
      if (['/chartur.js','/chartur.mjs'].includes(path))
        return r.fulfill({contentType:'text/javascript',path:resolve(__dirname,'../build'+path)});
      errors.push(path);
      return r.abort();
    });
    await p.goto('https://chart.test/');
    await p.waitForFunction(()=>window.mountChart);
    await p.evaluate(spec=>{
      const script=document.createElement('script');
      script.type='application/json';
      script.textContent=JSON.stringify(spec);
      document.querySelector('#embed').append(script);
      window.chart=mountChart(document.querySelector('#mount'),spec);
    },dates);
    await p.waitForFunction(()=>document.querySelector('#embed').report);
    assert.equal(await p.locator('details').count(),0);
    const old = await p.locator('#embed').evaluate(el=>el.toSVG());
    await p.evaluate(spec=>{
      const host=document.querySelector('#mount');
      window.chart=mountChart(host,spec,{table:true});
      document.querySelector('#embed').toggleAttribute('table',true);
    },dates);
    await p.locator('#embed summary').waitFor();
    assert.equal(await p.locator('#embed').evaluate(el=>el.toSVG()),old);
    for(const host of ['#mount','#embed']) {
      const root=p.locator(host);
      const summary=root.locator('summary'),section=root.locator('section');
      assert.equal(await root.locator('details').getAttribute('lang'),'da');
      assert.equal(await summary.textContent(),'Vis data');
      assert.equal(await root.locator('img').count(),0);
      assert.equal(await root.locator('caption').textContent(),title);
      assert.equal(await section.isVisible(),false);
      await summary.focus();
      await p.keyboard.press('Enter');
      await section.waitFor();
      assert.deepEqual(await root.locator('th[scope=col]').allTextContents(),['Dato','Facet','T','Gns. <2>']);
      assert.deepEqual(await root.locator('tbody tr').evaluateAll(rows=>rows.map(r=>Array.from(r.cells,c=>c.textContent))),[
        ['2024-02-28','A','1,5 °C','Mangler'],['2024-02-28','B','6 °C','Mangler'],
        ['2024-02-29','A','0 °C','0,75 °C'],['2024-02-29','B','9 °C','7,5 °C'],
        ['2024-03-10','A','Mangler','Mangler'],['2024-03-10','B','3 °C','6 °C']
      ]);
      await section.focus();
      await root.evaluate(el=>el.style.width='280px');
      await p.waitForFunction(id=>(id==='#embed'?document.querySelector(id):window.chart).report.width===320,host);
      assert.ok(await section.evaluate(el=>el.matches(':focus') && el.scrollWidth>el.clientWidth));
      await summary.focus();
      await p.keyboard.press('Space');
      assert.equal(await section.isVisible(),false);
    }
    assert.ok(await p.evaluate(()=>document.body.scrollWidth<=innerWidth));
    await p.evaluate(({scatter,csv})=>{
      chart.update(scatter,csv);
      document.querySelector('#embed script').textContent='{}';
    },{scatter,csv});
    await p.waitForFunction(()=>document.querySelector('#embed').error);
    assert.equal(await p.locator('#embed details').count(),0);
    assert.equal(await p.locator('#embed svg').count(),1);
    assert.deepEqual(await p.locator('#mount th[scope=col]').allTextContents(),['Category','Minutes','Reading']);
    assert.deepEqual(await p.locator('#mount tbody td').allTextContents(),['2.5','12 kg','5','Missing','9','18 kg']);
    await assert.rejects(p.evaluate(()=>chart.update({})));
    assert.equal(await p.locator('#mount details').count(),0);
    assert.equal(await p.locator('#mount svg').count(),1);
    await p.evaluate(spec=>{
      chart.update(spec);
      document.querySelector('#embed script').textContent=JSON.stringify(spec);
    },gallery[3]);
    await p.locator('#embed summary').waitFor();
    assert.equal(await p.locator('details').count(),2);
    await p.locator('#embed').evaluate(el=>{
      el.replaceChildren();
      el.setAttribute('data','/missing');
    });
    await p.waitForFunction(()=>document.querySelector('#embed').error?.message.includes('404'));
    assert.equal(await p.locator('#embed details').count(),0);
    await p.locator('#embed').evaluate((el,spec)=>{
      el.setAttribute('spec',JSON.stringify(spec));
      el.setAttribute('data','/readings.csv');
    },scatter);
    await p.locator('#embed summary').waitFor();
    assert.deepEqual(await p.locator('#embed tbody td').allTextContents(),['2.5','12 kg','5','Missing','9','18 kg']);
    await p.evaluate(()=>{
      document.querySelector('#embed').removeAttribute('table');
      chart.destroy();
    });
    await p.waitForFunction(()=>!document.querySelector('#embed').shadowRoot.querySelector('details'));
    assert.equal(await p.locator('details').count(),0);
    assert.equal(await p.locator('svg').count(),1);
    await assert.rejects(p.evaluate(spec=>mountChart(document.querySelector('#mount'),spec,{table:'yes'}),dates),/boolean/);
    await p.evaluate(spec=>{
      const host=document.querySelector('#mount');
      const chart=mountChart(host,spec,{table:true,responsive:false});
      if(!host.querySelector('details')) throw Error('Missing fixed-size table');
      window.chart=mountChart(host,spec,{responsive:false});
      chart.destroy();
    },dates);
    assert.equal(await p.locator('#mount details').count(),0);
    assert.equal(await p.locator('#mount svg').count(),1);
    assert.deepEqual(errors,[]);
    console.log(name,'passed keyboard access, resizing, escaped text, updates, errors and cleanup for both table APIs');
  } finally { await b.close() }
}

(async()=>{
  checkBytes();
  const targets=process.argv.slice(2);
  for(const name of targets.length?targets:['chromium','firefox','webkit']) await browserTest(name);
})().catch(error=>{console.error(error);process.exitCode=1});
