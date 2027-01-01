'use strict';

const fs = require('node:fs');
const {resolve} = require('node:path');
const assert = require('node:assert/strict');
const engine = require('../engine.cjs').createEngine(fs.readFileSync(resolve(__dirname,'../build/chartur.wasm')));
const facets = {
  type:'layers', title:'Temperatur', locale:'da', unit:' °C', height:780, dateX:true,
  categories:['2024-02-28','2024-02-28','2024-02-29','2024-02-29','2024-03-09','2024-03-09'],
  facet:['Øst','Vest','Øst','Vest','Øst','Vest'],
  series:[{name:'T',values:[1.5,6,0,9,null,3]}],
  layers:[{mark:'point',y:'T'},{mark:'line',y:'T',stat:'rolling',window:2,label:'Gns. <2>'}]
};
const dense = {type:'line',width:320,height:400,compact:true,
  categories:Array.from({length:4000},(_,i)=>'Sample '+i),
  series:[{name:'Level',values:Array.from({length:4000},(_,i)=>i)}]};
const bars = {type:'bar',categories:['A','B','C'],series:[{name:'One',values:[5,-7,8]},{name:'Two',values:[4,3,2]}]};

function checkPositions(){
  const examples = [...require('../web/examples.json'),...require('../web/grammar-examples.json'),facets,dense];
  for(const s of examples){
    const {inspection,table,...result}=engine(s,'','inspect');
    assert.deepEqual(result,engine(s));
    assert.deepEqual({...result,table},engine(s,'','table'));
    assert.deepEqual({...result,inspection},engine(s,'','positions'));
    const rows=inspection.panels.flat();
    assert.deepEqual(rows.map(p=>p[0]).sort((a,b)=>a-b),s.categories.map((_,i)=>i));
    inspection.panels.forEach((points,i)=>{
      const {plot,name}=result.report.panels?.[i]??result.report;
      const {x,y,width,height}=plot;
      for(const [index,axis,...values] of points){
        if(s.facet)assert.equal(name,s.facet[index]);
        const [u,v,w,h]=inspection.sideways?[y,x,height,width]:[x,y,width,height];
        assert.ok(axis>=u-.02&&axis<=u+w+.02);
        for(const z of values)assert.ok(z>=v-.02&&z<=v+h+.02);
      }
    });
  }
  assert.ok(engine(dense,'','inspect').report.omitted>3000);
}

async function browserTest(name){
  const browser=await require('playwright-core')[name].launch();
  try{
    const p=await browser.newPage({hasTouch:true,viewport:{width:840,height:950}});
    const errors=[];
    p.setDefaultTimeout(7500);
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',r=>{
      const path=new URL(r.request().url()).pathname;
      if(path==='/')return r.fulfill({contentType:'text/html',body:`<!doctype html>
        <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
        <script defer src="/chartur.js"></script>
        <script type="module">import {mount} from './chartur.mjs';window.mountChart=mount</script>
        <div id="mount" style="width:700px"></div>
        <chartur-chart id="embed" table style="width:700px"><script type="application/json">${JSON.stringify(facets)}</script></chartur-chart>`});
      if(['/chartur.js','/chartur.mjs'].includes(path))
        return r.fulfill({contentType:'text/javascript',path:resolve(__dirname,'../build'+path)});
      if(path==='/missing')return r.fulfill({status:404,body:'Missing'});
      errors.push(path);return r.abort();
    });
    await p.goto('https://chart.test/');
    await p.waitForFunction(()=>window.mountChart&&document.querySelector('#embed').report);
    await p.evaluate(s=>window.chart=mountChart(document.querySelector('#mount'),s),facets);
    const embed=p.locator('#embed'),host=p.locator('#mount');
    const original=await embed.evaluate(el=>el.toSVG());
    assert.equal(await p.getByRole('slider').count(),0);
    await assert.rejects(p.evaluate(s=>mountChart(document.querySelector('#mount'),s,{inspect:'true'}),facets),/boolean/);
    await p.evaluate(s=>{
      window.chart=mountChart(document.querySelector('#mount'),s,{inspect:true});
      document.querySelector('#embed').toggleAttribute('inspect',true);
    },facets);
    await embed.getByRole('slider').waitFor();
    await p.keyboard.press('Tab');
    assert.ok(await host.getByRole('slider').evaluate(el=>el.matches(':focus')));
    assert.match(await host.getByRole('slider').getAttribute('aria-valuetext'),/Række 1 af 6/);
    await p.keyboard.press('Escape');
    assert.equal(await host.locator('details').count(),0);
    assert.equal(await embed.locator('details').count(),1);
    for(const root of [host,embed]){
      const cursor=root.getByRole('slider'),card=root.locator('[data-chartur-callout]');
      const point=root.locator('[data-panel="1"] [data-layer="0"] circle[data-row="1"]');
      const guide=root.locator('[data-chartur-guide]');
      const aligned=async()=>{
        const box=await point.boundingBox(),line=await guide.boundingBox();
        assert.ok(Math.abs(line.x-box.x-box.width/2)<1.1,'Guide misses selected date');
        const dot=await guide.locator('i').first().boundingBox();
        assert.ok(Math.abs(dot.y+dot.height/2-box.y-box.height/2)<1.1,'Dot misses selected point');
      };
      await point.hover();
      await card.waitFor();
      assert.equal(await cursor.getAttribute('aria-valuenow'),'4');
      assert.match(await cursor.getAttribute('aria-valuetext'),/Række 4 af 6, Vest · 2024-02-29, T 9 °C, Gns. <2> 7,5 °C/);
      assert.match(await card.textContent(),/Gns. <2>7,5 °C/);
      await aligned();
      await p.keyboard.press('Escape');
      assert.ok(await card.isHidden());
      await point.tap();
      await card.waitFor();
      assert.equal(await cursor.getAttribute('aria-valuenow'),'4');
      await cursor.focus();
      await cursor.press('ArrowRight');
      assert.match(await card.textContent(),/Øst · 2024-03-09TMangler/);
      assert.equal(await guide.locator('i').count(),0);
      await cursor.press('Home');
      assert.equal(await cursor.getAttribute('aria-valuenow'),'1');
      await cursor.press('End');
      assert.equal(await cursor.getAttribute('aria-valuenow'),'6');
      await cursor.press('ArrowLeft');await cursor.press('ArrowLeft');
      if(root===embed)assert.equal(await embed.evaluate(el=>el.toSVG()),original);
      await root.evaluate(el=>el.style.width='328px');
      await p.waitForFunction(id=>(id==='mount'?window.chart:document.getElementById(id)).report.width===328,await root.getAttribute('id'));
      assert.ok(await cursor.evaluate(el=>el.matches(':focus')));
      await aligned();
      assert.ok(await card.evaluate(el=>el.getBoundingClientRect().right<=el.parentElement.getBoundingClientRect().right));
      await cursor.press('Escape');
      assert.ok(await card.isHidden());
    }
    await embed.evaluate(el=>el.removeAttribute('inspect'));
    await p.waitForFunction(()=>!document.querySelector('#embed').shadowRoot.querySelector('[role=slider]'));
    assert.equal(await embed.locator('details').count(),1);

    const card=host.locator('[data-chartur-callout]'),cursor=host.getByRole('slider');
    for(const spec of [bars,{...bars,type:'horizontal'},{...bars,type:'layers',layers:bars.series.map(s=>({mark:'bar',y:s.name}))}]){
      await p.evaluate(s=>chart.update(s),spec);
      await host.locator('rect[data-row="1"]').last().hover();
      assert.equal(await cursor.getAttribute('aria-valuenow'),'2');
      assert.match(await card.textContent(),/BOne-7Two3/);
      assert.equal(await cursor.getAttribute('aria-orientation'),spec.type==='horizontal'?'vertical':'horizontal');
    }
    await p.evaluate(()=>chart.update({type:'scatter',x:'Time',y:'Reading',xLabel:'Minutes'},'Time,Reading\n2,90\n2,10\n7,0'));
    assert.ok(await card.isHidden());
    await host.locator('circle[data-row="1"]').hover();
    assert.match(await card.textContent(),/Minutes2Reading10/);
    await p.evaluate(s=>chart.update(s),dense);
    await cursor.focus();
    await cursor.press('Home');await cursor.press('ArrowRight');
    assert.match(await card.textContent(),/Sample 1Level1$/);
    await cursor.press('End');
    assert.match(await card.textContent(),/Sample 3999Level3999/);
    await p.evaluate(()=>chart.update({type:'layers',categories:['A','<img src=x>','C'],series:[{name:'Index',values:[7,11,3]}],layers:[{mark:'line',y:'Index'}]}));
    await host.locator('svg').scrollIntoViewIfNeeded();
    const plot=await p.evaluate(()=>{
      const svg=document.querySelector('#mount svg').getBoundingClientRect();
      const {width,height,plot}=chart.report;
      return [svg.left+(plot.x+plot.width/2)*svg.width/width,svg.top+(plot.y+plot.height/2)*svg.height/height];
    });
    await p.mouse.move(...plot);
    assert.match(await card.textContent(),/<img src=x>Index11/);
    assert.equal(await host.locator('img').count(),0);
    await assert.rejects(p.evaluate(()=>chart.update({})));
    assert.equal(await cursor.count(),0);
    assert.equal(await host.locator('svg').count(),1);
    await p.evaluate(s=>chart.update(s),bars);
    assert.equal(await cursor.count(),1);
    await host.evaluate(el=>el.style.width='300px');
    await p.evaluate(()=>chart.update({labels:false,height:340,categories:['Northwest','Southwest'],
      series:Array.from({length:8},(_,i)=>({name:'Registered local businesses '+(i+1),values:[12000+i,800+i]}))}));
    await cursor.focus();
    await cursor.press('Home');
    assert.ok(await card.evaluate(el=>el.scrollHeight>el.clientHeight));
    await cursor.press('PageDown');
    assert.ok(await card.evaluate(el=>el.scrollTop>0));
    await host.evaluate(el=>{el.style.width='234px';window.chart.resize()});
    assert.ok(await card.evaluate(el=>el.scrollWidth<=el.clientWidth &&
      el.getBoundingClientRect().right<=el.parentElement.getBoundingClientRect().right));
    await cursor.press('End');
    assert.equal(await card.evaluate(el=>el.scrollTop),0);
    await p.evaluate(()=>chart.destroy());
    assert.equal(await host.locator('*').count(),0);
    await host.evaluate((el,spec)=>{
      window.chart=mountChart(el,spec,{inspect:true,table:true,responsive:false});
    },bars);
    await cursor.focus();
    await host.evaluate(el=>el.replaceChildren());
    await assert.rejects(p.evaluate(()=>chart.resize()),/destroyed/);
    await embed.evaluate(el=>el.setAttribute('inspect',''));
    await embed.getByRole('slider').waitFor();
    await embed.getByRole('slider').focus();
    await embed.evaluate(el=>{el.replaceChildren();el.setAttribute('data','/missing')});
    await p.waitForFunction(()=>document.querySelector('#embed').error?.message.includes('404'));
    assert.equal(await embed.getByRole('slider').count(),0);
    assert.equal(await embed.locator('details').count(),0);
    assert.deepEqual(errors,[]);
    console.log(name,'inspection passed for hover, touch, keyboard, facets, dates, missing data, compact lines, bars and cleanup');
  }finally{await browser.close()}
}
(async()=>{
  checkPositions();
  const targets=process.argv.slice(2);
  for(const name of targets.length?targets:['chromium','firefox','webkit'])await browserTest(name);
})().catch(err=>{console.error(err);process.exitCode=1});
