'use strict';
// Exercise the independent classic and ES module bundles in the same page.
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const bars=(...categories)=>({type:'bar',height:360,categories,
  series:[{name:'Count',values:categories.map((_,i)=>10+i)}]});
const days=(...categories)=>({...bars(...categories),type:'layers',dateX:true,layers:[{mark:'point',y:'Count'}]});
const initial=bars('Mon','Tue','Wed');
const other=bars('Wed','Mon','Fri');

async function run(name){
  const browser=await require('playwright-core')[name].launch();
  try{
    const p=await browser.newPage({viewport:{width:1100,height:820},hasTouch:true});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(5000);
    await p.route('**/*',r=>{
      const path=new URL(r.request().url()).pathname;
      if(['/chartur.js','/chartur.mjs'].includes(path))
        return r.fulfill({contentType:'text/javascript',path:resolve(__dirname,'../build'+path)});
      return r.fulfill({contentType:'text/html',body:`<!doctype html>
        <meta charset="utf-8"><script defer src="/chartur.js"></script>
        <style>body{display:grid;grid-template-columns:490px 490px;gap:6px}</style>
        <chartur-chart id="a" link="week"><script type="application/json">${JSON.stringify(initial)}</script></chartur-chart>
        <div id="b"></div>
        <chartur-chart id="c" inspect><script type="application/json">${JSON.stringify(initial)}</script></chartur-chart>
        <div id="d"></div><iframe hidden></iframe>
        <script type="module">import {mount} from './chartur.mjs';window.mount=mount</script>`});
    });
    await p.goto('https://chart.test/');
    await p.waitForFunction(()=>window.mount&&a.report&&c.report);
    await p.evaluate(spec=>{
      window.chart=mount(b,spec,{link:' week ',table:true});
      window.separate=mount(d,spec,{link:'other'});
      const doc=document.querySelector('iframe').contentDocument;
      window.inFrame=mount(doc.body,spec,{link:'week'});
    },other);
    const a=p.locator('#a'),b=p.locator('#b'),c=p.locator('#c'),d=p.locator('#d');
    const card=host=>host.locator('[data-chartur-callout]');
    const slider=host=>host.getByRole('slider');
    const mark=(host,i)=>host.locator('rect[data-row="'+i+'"]');
    const focused=host=>slider(host).evaluate(el=>el.matches(':focus'));
    const hidden=async host=>{
      assert.ok(await card(host).isHidden());
      assert.ok(await host.locator('[data-chartur-guide]').isHidden());
    };
    const reading=async(host,row,label,count)=>{
      assert.ok(await card(host).isVisible());
      assert.ok(await host.locator('[data-chartur-guide]').isVisible());
      assert.equal(await slider(host).getAttribute('aria-valuenow'),String(row));
      assert.equal(await card(host).locator('strong').textContent(),label);
      assert.equal(await card(host).locator('b').last().textContent(),String(count));
    };
    const change=spec=>a.evaluate((el,spec)=>new Promise((resolve,reject)=>{
      el.addEventListener('chartur-ready',()=>resolve(),{once:true});
      el.addEventListener('chartur-error',e=>reject(e.detail),{once:true});
      el.querySelector('script').textContent=JSON.stringify(spec);
    }),spec);
    const update=spec=>p.evaluate(s=>chart.update(s),spec);
    const original=await a.evaluate(el=>el.toSVG());
    await mark(a,0).hover();
    await reading(a,1,'Mon',10);await reading(b,2,'Mon',11);
    await hidden(c);await hidden(d);
    assert.ok(await p.evaluate(()=>document.querySelector('iframe').contentDocument.querySelector('[data-chartur-guide]').hidden));
    await mark(a,1).hover();
    await reading(a,2,'Tue',11);await hidden(b);
    await p.mouse.move(0,0);
    await hidden(a);await hidden(b);
    await mark(b,0).tap();
    await reading(a,3,'Wed',12);await reading(b,1,'Wed',10);
    assert.ok(await focused(b));
    await p.keyboard.press('ArrowRight');
    await reading(a,1,'Mon',10);await reading(b,2,'Mon',11);
    assert.equal(await a.evaluate(el=>el.toSVG()),original);
    // Peer redraws and an active chart update preserve the same unique key.
    await a.evaluate(el=>el.style.width='326px');
    await p.waitForFunction(()=>a.report.width===326);
    await reading(a,1,'Mon',10);
    await change(bars('Tue','Wed','Mon'));
    await reading(a,3,'Mon',12);
    await update(bars('Mon','Sat'));
    await reading(b,1,'Mon',10);await reading(a,3,'Mon',12);
    assert.ok(await focused(b));
    await update(bars('Wed','Sat'));
    await hidden(a);await hidden(b);
    assert.ok(await focused(b));
    await p.keyboard.press('Home');
    await reading(a,2,'Wed',11);
    await p.keyboard.press('Escape');
    await hidden(a);await hidden(b);
    // A row exists even when a value is missing. Join another element and
    // a detached module host after the selection has already been made.
    const gap=bars('Tue','Wed','Mon');
    gap.series[0].values[1]=null;
    await change(gap);
    await p.keyboard.press('Home');
    await reading(a,2,'Wed','Missing');
    await c.evaluate(el=>el.setAttribute('link','week'));
    await reading(c,3,'Wed',12);
    await p.evaluate(spec=>{
      window.extra=document.createElement('div');
      extra.id='extra';
      window.late=mount(extra,spec,{link:'week',responsive:false});
      document.body.append(extra);
    },initial);
    await reading(p.locator('#extra'),3,'Wed',12);
    await slider(c).focus();await p.keyboard.press('Home');
    await reading(a,3,'Mon',12);
    await hidden(b);
    await p.evaluate(()=>extra.remove());
    await assert.rejects(p.evaluate(()=>late.resize()),/destroyed/);
    await c.evaluate(el=>el.removeAttribute('link'));
    await hidden(a);
    await slider(b).focus();
    // Duplicate keys are ambiguous on either side, even with one matching row elsewhere.
    await change(bars('Wed','Wed','Sat'));
    await p.keyboard.press('Home');
    await hidden(a);await reading(b,1,'Wed',10);
    await slider(a).focus();await p.keyboard.press('Home');
    await reading(a,1,'Wed',10);await hidden(b);
    await p.keyboard.press('End');
    await reading(b,2,'Sat',11);
    await a.evaluate(el=>el.setAttribute('link','other'));
    await hidden(b);
    await change(days('2024-02-29','2024-03-05'));
    await a.evaluate(el=>el.setAttribute('link','week'));
    await update(bars('2024-02-29','2024-03-05'));
    await slider(a).focus();await p.keyboard.press('Home');
    await hidden(b);
    await update(days('2024-02-28','2024-02-29'));
    await reading(b,2,'2024-02-29',11);
    await p.keyboard.press('End');await hidden(b);

    // Numeric CSV values match actual xs across locales, regardless of labels.
    await change({...bars('North','South'),type:'scatter',xs:[2.5,2.500001]});
    await p.evaluate(()=>chart.update({type:'scatter',locale:'da',x:'x',y:'Count'},'x;Count\n2,500002;1\n2,5;12'));
    await slider(a).focus();await p.keyboard.press('Home');
    await reading(b,2,'2,5',12);
    await p.keyboard.press('End');await hidden(b);
    await p.keyboard.press('Home');
    await assert.rejects(update({}));
    await hidden(b);
    await update({...bars('Other','North'),type:'scatter',xs:[2.5,3]});
    await reading(b,1,'Other',10);
    const faceted={...days('One','One','Two','Two'),dateX:false,height:680,facet:['East','West','East','West']};
    await change(faceted);
    await update({...faceted,facet:['West','East','West','East']});
    await slider(a).focus();await p.keyboard.press('Home');
    await reading(b,2,'East · One',11);
    await p.keyboard.press('ArrowRight');await reading(b,1,'West · One',10);
    await a.evaluate(el=>el.remove());
    await hidden(b);
    await c.evaluate(el=>el.setAttribute('link','week'));
    await update(initial);
    await slider(b).focus();await p.keyboard.press('End');
    await reading(c,3,'Wed',12);
    await p.evaluate(()=>chart.destroy());
    await hidden(c);
    await p.evaluate(()=>{separate.destroy();inFrame.destroy()});
    await c.evaluate(el=>el.removeAttribute('link'));
    await slider(c).focus();await reading(c,1,'Mon',10);
    for(const options of [{link:''},{link:'  '},{link:4},{link:'week',inspect:false}])
      await assert.rejects(p.evaluate(([s,o])=>mount(b,s,o),[initial,options]),/link/);
    assert.deepEqual(errors,[]);
    console.log(name,'linked cursor passed for labels, dates, numeric CSV, facets, updates and teardown');
  }finally{await browser.close()}
}
(async()=>{
  for(const name of process.argv.length>2?process.argv.slice(2):['chromium','firefox','webkit'])await run(name);
})().catch(err=>{console.error(err);process.exitCode=1});
