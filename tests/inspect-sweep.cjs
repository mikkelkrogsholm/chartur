'use strict';
// Run after building the web module. Use the SVG actually drawn on screen
// as the geometry oracle, independently of the optional inspection channel.
const {fixture}=require('./grammar.cjs');
const {resolve}=require('node:path');
const assert=require('node:assert/strict');

function cases(){
  const plans=Array.from({length:40},(_,seed)=>({...fixture(seed),height:1080}));
  plans.push({type:'layers',height:960,
    categories:['A','A','B','B','C','C'],facet:['East','West','East','West','East','West'],
    series:[{name:'T',values:[null,1,7,null,3,6]}],
    layers:[{mark:'line',y:'T'},{mark:'point',y:'T'}]});
  // Two vertical line segments in different panels share the same x.
  plans.push({...plans.at(-1),xs:[1,1,1,1,2,2],
    series:[{name:'T',values:[20,1,7,30,3,6]}]});
  const ramp=Array.from({length:1024},(_,i)=>i);
  plans.push({type:'line',compact:true,height:420,categories:ramp.map(i=>'Sample '+i),
    series:[{name:'Flow',values:ramp}]});
  return plans;
}

function exercise({spec,seed}){
  const host=document.querySelector('main');
  host.style.width='260px';
  const chart=window.mount(host,spec,{table:true,inspect:true});
  const slider=host.querySelector('[role=slider]'),guide=host.querySelector('[data-chartur-guide]');
  const card=host.querySelector('[data-chartur-callout]'),rows=host.querySelector('tbody').rows;
  const stats={layouts:0,panels:0,rows:0,missing:0,hits:0,screenHits:0,vertices:0,omitted:0,maxError:0};
  const bounds=el=>el.getBoundingClientRect();
  const key=key=>slider.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true}));
  const move=(mark,x,y)=>mark.dispatchEvent(new PointerEvent('pointermove',
    {bubbles:true,pointerType:'mouse',clientX:x,clientY:y}));
  const points=path=>Array.from(path.getAttribute('d').matchAll(/[ML](-?[.\d]+) (-?[.\d]+)/g),
    ([,x,y])=>new DOMPoint(+x,+y).matrixTransform(path.getScreenCTM()));
  let context;
  function check(test,message){
    if(!test)throw Error('seed '+seed+' '+context+' '+message);
  }
  function aligned(error,label){
    stats.maxError=Math.max(stats.maxError,error);
    check(error<1.1,label+' missed by '+error+'px');
  }
  function selected(i){
    const facet=spec.facet?.[i];
    const label=(facet?facet+' · ':'')+spec.categories[i];
    check(!card.hidden&&!guide.hidden&&+slider.getAttribute('aria-valuenow')===i+1,
      'expected row '+i+' got '+(+slider.getAttribute('aria-valuenow')-1));
    check(card.querySelector('strong').textContent===label,'expected '+label);
    const cells=Array.from(rows[i].cells).slice(facet?2:1);
    const values=card.querySelectorAll('b');
    check(cells.length===values.length&&cells.every((cell,j)=>cell.textContent===values[j].textContent),
      'wrong source or transformed value');
  }
  try{
    slider.focus({preventScroll:true});
    for(const [width,scale] of [[260,.77],[1120,1],[360,1.25]]){
      host.style.transform='scale('+scale+')';
      host.style.width=width+'px';
      chart.resize();
      context='width '+width;
      stats.layouts++;
      check(slider.matches(':focus'),'lost keyboard focus');
      selected(stats.layouts===1?0:rows.length-1);
      const svg=host.querySelector('svg'),box=bounds(svg);
      const panels=Array.from(svg.querySelectorAll('g[data-panel]'));
      if(!panels.length)panels.push(svg);
      stats.panels+=panels.length;
      const names=Array.from(new Set(spec.facet||['']));
      check(names.length===panels.length,'facet count');
      const indices=names.map(name=>spec.categories.map((_,i)=>i).filter(i=>!spec.facet||spec.facet[i]===name));
      const ramp=spec.compact&&points(svg.querySelector('path[data-line]'));
      if(ramp){
        check(width>360||ramp.length<rows.length,'line was not compacted');
        stats.omitted+=rows.length-ramp.length;
      }
      const geometry=[];
      for(let i=0;i<rows.length;i++){
        context='width '+width+' row '+i;
        key(i?'ArrowRight':'Home');
        selected(i);
        const b=bounds(card);
        check(b.left>=box.left-1&&b.right<=box.right+1&&b.top>=box.top-1&&b.bottom<=box.bottom+1,
          'callout escapes SVG');
        const x=bounds(guide).left;
        const ys=Array.from(guide.children,dot=>{const b=bounds(dot);return b.top+b.height/2});
        geometry.push({x,ys});
        if(spec.series.every(s=>s.values[i]===null)){
          check(!ys.length,'phantom value for empty row');
          stats.missing++;
        }
        if(ramp){
          // Even unpainted samples must align with the straight line.
          const at=axis=>ramp[0][axis]+(ramp.at(-1)[axis]-ramp[0][axis])*i/(rows.length-1);
          aligned(Math.hypot(x-at('x'),ys[0]-at('y')),'compact sample');
        }
        stats.rows++;
      }
      panels.forEach((panel,p)=>{
        context='width '+width+' panel '+p;
        for(const mark of panel.querySelectorAll('circle[data-row],rect[data-row]')){
          const b=bounds(mark),x=b.left+b.width/2,y=b.top+b.height/2;
          const i=indices[p][+mark.dataset.row];
          move(mark,x,y);
          selected(i);
          if(mark.localName==='circle'){
            aligned(Math.abs(geometry[i].x-x),'point guide');
            aligned(Math.min(...geometry[i].ys.map(v=>Math.abs(v-y))),'point dot');
          }
          stats.hits++;
          // Resolve the frontmost mark too. Coincident points and overlaid
          // layers can make this a different row than the one underneath.
          const front=document.elementFromPoint(x,y);
          if(front?.matches('circle[data-row],rect[data-row]')&&panel.contains(front)){
            move(front,x,y);
            selected(indices[p][+front.dataset.row]);
            stats.screenHits++;
          }
        }
        for(const path of panel.querySelectorAll('path[data-line],path[data-band]')){
          if(ramp){
            // Exact fractional coordinates, before physical device rounding.
            for(const i of [1,103,377,678,1021]){
              const {x,ys}=geometry[i];
              move(path,x,ys[0]);
              selected(i);
            }
            continue;
          }
          for(const {x,y} of points(path)){
            const distances=indices[p].map(i=>Math.min(...geometry[i].ys.map(v=>Math.hypot(geometry[i].x-x,v-y))));
            aligned(Math.min(...distances),'path vertex');
            // No data-row on paths. Exercise coordinate hit testing too.
            move(path,x,y);
            selected(indices[p][distances.indexOf(Math.min(...distances))]);
            stats.vertices++;
          }
        }
      });
      key('End');
    }
    return stats;
  }finally{chart.destroy()}
}

async function sweep(name){
  const browser=await require('playwright-core')[name].launch();
  try{
    const page=await browser.newPage({viewport:{width:1440,height:1500}});
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.route('**/*',r=>new URL(r.request().url()).pathname==='/chartur.mjs'
      ?r.fulfill({contentType:'text/javascript',path:resolve(__dirname,'../build/chartur.mjs')})
      :r.fulfill({contentType:'text/html',body:'<!doctype html><main style="transform-origin:top left"></main><script type="module">import {mount} from "./chartur.mjs";window.mount=mount</script>'}));
    await page.goto('https://chart.test/');
    const total={};
    for(const [seed,spec] of cases().entries()){
      const stats=await page.evaluate(exercise,{seed,spec});
      for(const [key,value] of Object.entries(stats))
        total[key]=key==='maxError'?Math.max(total[key]||0,value):(total[key]||0)+value;
    }
    assert.deepEqual(errors,[]);
    console.log(name,total);
  }finally{await browser.close()}
}
(async()=>{
  for(const name of process.argv.length>2?process.argv.slice(2):['chromium','firefox','webkit'])await sweep(name);
})().catch(err=>{console.error(err);process.exitCode=1});
