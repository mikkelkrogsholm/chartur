'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const {execFileSync} = require('node:child_process');
const {chromium} = require('playwright-core');
const inspect = require('./bench-browser.cjs');
const examples = require('../web/examples.json');
const grammar = require('../web/grammar-examples.json');
const engine = require('../engine.cjs').createEngine(fs.readFileSync('build/chartur.wasm'));

function* recipes() {
  for (const example of examples) {
    const {type, annotations, highlight, reference, referenceLabel, compact, ...rest} = example;
    const value = example.series[0].values.find(Number.isFinite);
    const layers = [{mark:'rule', value, label:'First value', dashed:true}];
    yield {...rest,type:'layers',recipe:type,layers};
    const categories = [...rest.categories,...rest.categories];
    const facet = categories.map((v,i)=>i<rest.categories.length?'East':'West');
    const series = rest.series.map(s=>({name:s.name,values:[...s.values,...s.values.map(v=>v==null?null:v*2)]}));
    if (rest.xs) rest.xs = [...rest.xs,...rest.xs];
    yield {...rest,series,categories,facet,type:'layers',recipe:type,layers};
  }
  yield* grammar.filter(s=>s.recipe);
}
function near(a,b) { assert.ok(Math.abs(a-b)<0.05, a+' vs '+b); }

async function run(){
  const browser = await chromium.launch();
  const inputs = [...recipes()];
  const failures = [];
  let charts=0, panels=0;
  try {
    const page = await browser.newPage();
    for(const input of inputs) for(const width of [360,720,1200]){
      const spec={...input,width,height:input.facet?820:520};
      try {
        const {report,svg}=engine(spec);
        assert.equal(report.recipe,spec.recipe);
        const native = verb=>execFileSync('build/chartur',[verb,'-'],{input:JSON.stringify(spec),encoding:'utf8'});
        assert.equal(native('render'),svg);
        assert.deepEqual(JSON.parse(native('inspect')),report);
        assert.equal(report.panels.length,new Set(spec.facet||['']).size);
        const dom = await page.evaluate(inspect,svg);
        assert.deepEqual(dom.errors,[]);
        const data = await page.evaluate(svg=>{
          const doc = new DOMParser().parseFromString(svg,'image/svg+xml');
          return [...doc.querySelectorAll('g[data-panel]')].map(g=>({
            series:g.querySelectorAll('g[data-recipe] g[data-series]').length,
            rule:g.querySelector('path[data-rule]')?.getAttribute('d'),
            bars:[...g.querySelectorAll('[data-recipe] rect[data-row]')].map(b=>['x','y','width','height'].map(k=>+b.getAttribute(k)))
          }));
        },svg);
        for(const [i,p] of report.panels.entries()) {
          const {x,y,width:w,height:h}=p.plot;
          assert.equal(data[i].series,spec.series.length);
          for(const [bx,by,bw,bh] of data[i].bars) {
            assert.ok(bx>=x-.04 && by>=y-.04 && bx+bw<=x+w+.04 && by+bh<=y+h+.04,'bar outside domain');
          }
          if (data[i].rule && report.scale==='linear') {
            const [a,b] = data[i].rule.match(/-?[\d.]+/g).map(Number);
            const [low,high]=report.domain;
            const ratio=(spec.layers.find(v=>v.mark==='rule').value-low)/(high-low);
            if(['dot','horizontal','dumbbell'].includes(spec.recipe)) near(a,x+w*ratio);
            else near(b,y+h*(1-ratio));
          }
          panels++;
        }
        charts++;
      } catch(e) {failures.push({title:spec.title,recipe:spec.recipe,width,error:e.message.slice(0,200)})}
    }
  } finally {await browser.close()}
  fs.writeFileSync('build/recipes.json',JSON.stringify({charts,panels,failures},null,2));
  console.log({charts,panels,errors:failures.length},failures.slice(0,3));
  assert.equal(failures.length,0);
}
run().catch(e=>{console.error(e);process.exitCode=1});
