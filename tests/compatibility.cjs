'use strict';
// Supply the previous renderer as an external input. No downloads required.
const fs = require('node:fs');
const {createEngine} = require('../engine.cjs');
const assert = require('node:assert/strict');
const then = createEngine(fs.readFileSync(process.argv[2]));
const now = createEngine(fs.readFileSync('build/chartur.wasm'));
let count=0;
for(const suite of ['synthetic','stress','annotations','gallery','dumbbell','difference']) {
  const cases = require('./cases/'+suite+'.cjs');
  for(const {id,spec,sizes=cases.sizes} of cases.datasets()) {
    for(const [width,height] of sizes) {
      const input = {...spec,width,height};
      const prev=then(input), next=now(input);
      assert.ok(prev.svg===next.svg,'Changed SVG for '+id+' at '+width);
      assert.deepEqual(prev.report,next.report,'Changed report for '+id+' at '+width);
      count++;
    }
  }
}
console.log(count,'identical SVGs and reports');
