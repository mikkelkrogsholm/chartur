'use strict';
// Exercise dimensions between the benchmark breakpoints and compare planner
// counts with the labels actually painted by the browser.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright-core');
const { execFileSync } = require('node:child_process');
const inspect = require('./bench-browser.cjs');
const engine = require('../engine.cjs').createEngine(fs.readFileSync('build/chartur.wasm'));

function* variants() {
  let seed = 7981;
  function int(n) { seed = (1664525 * seed + 1013904223) >>> 0; return Math.floor(n * seed / 4294967296); }
  const pick = a => a[int(a.length)];
  for (let i=0;i<500;i++) {
    const type = ['line','bar','horizontal','area','stacked','scatter','dot','dumbbell','slope','difference'][i%10];
    const n = type === 'slope' ? 2 : 1 + int(32);
    const count = ['difference','dumbbell'].includes(type) ? 2 : pick([1,1,1,2,4,5,6,8]);
    const title = pick(['Quarterly results', 'How much did the number of registered households change across regions?']);
    const prefix = pick(['District ', '','Group of residents in district ', '2025–']);
    const scale = pick([1, 0.000125, 502532, 0.1, 1.075]);
    const categories = Array.from({length:n}, (_,j) => prefix+(j+1));
    const series = Array.from({length:count}, (_,j) => ({
      name:pick(['Region ','A very long series label number ','Series ']) + (j+1),
      values: categories.map(()=> (int(141)-50)*scale)
    }));
    yield {width:320+int(900),height:320+int(400),categories,series,type,title,
      ...(type==='scatter'?{xs:categories.map((_,j)=>j*23+1)}:{}),
      ...(int(3)===0?{annotations:[{text:'A particular point',row:int(n)}]}:{}),
      ...(int(4)===0?{reference:3*scale,referenceLabel:'Baseline'}:{}),
      note:pick(['','Subject to revision']),source:pick(['','Illustrative data']),
      subtitle:pick(['','Year-on-year change from the same time last year, measured in units']),
      xLabel:pick(['','District']),yLabel:pick(['','Volume']),
      unit:pick(['','%',' km',' DKK per person']),theme:pick(['paper','nordic','ink','night','bold'])
    };
  }
}
async function run() {
  const browser = await chromium.launch({args:['--no-sandbox']});
  const failures = [];
  let full=0, improved=0, recovered=0, total=0;
  try {
    const page = await browser.newPage();
    for (const [i,spec] of [...variants()].entries()) {
      total++;
      try {
        const plan = engine(spec,'','fit');
        if (i%25===0) assert.deepEqual(plan,JSON.parse(execFileSync('build/chartur',['fit','-'],{input:JSON.stringify(spec)})));
        const chosen = plan.candidates.find(x=>x.width===plan.recommended.width && x.height===plan.recommended.height);
        const first=plan.candidates[0];
        assert.ok(chosen && !chosen.error);
        if (first.error) recovered++;
        else if (first!==chosen) improved++;
        if (plan.fullCoverage) full++;
        assert.ok(chosen.width>=spec.width && chosen.height>=spec.height);
        for (const candidate of new Set([first,chosen])) {
          if (candidate.error) continue;
          const {width,height,coverage:c} = candidate;
          const {svg,report} = engine({...spec,width,height});
          assert.deepEqual(report,candidate);
          const dom = await page.evaluate(inspect,svg);
          assert.equal(new Set(dom.categories.map(t=>t.text)).size, dom.categories.length, "Ambiguous category labels");
          assert.equal(new Set(dom.seriesLabels).size, dom.seriesLabels.length, "Ambiguous series labels");
          assert.equal(c.visibleCategories,dom.categories.length);
          assert.equal(c.fullCategories,dom.categories.filter(t=>spec.categories[t.index]===t.text).length);
          if (dom.errors.length) failures.push({i,width,height,errors:dom.errors.slice(0,3)});
        }
      } catch(e) { failures.push({i,errors:[e.message.slice(0,200)]}); }
    }
  } finally { await browser.close(); }
  const summary = {total,full,improved,recovered,errors:failures.length};
  fs.writeFileSync('build/fit.json',JSON.stringify({summary,failures},null,2));
  console.log(summary,failures.slice(0,3));
  assert.equal(failures.length,0);
}
if (require.main===module) run().catch(e=>{console.error(e);process.exitCode=1;});
module.exports = variants;
