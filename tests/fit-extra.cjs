'use strict';
// Exercise requested sizes beyond the standard fixture panel.
const fs = require('node:fs');
const variants = require('./fit.cjs');
const inspect = require('./bench-browser.cjs');
const {chromium} = require('playwright-core');
const {createEngine} = require('../engine.cjs');
const engine = createEngine(fs.readFileSync(process.argv[2] || 'build/chartur.wasm'));
(async () => {
  const b = await chromium.launch();
  try {
    const page = await b.newPage();
    let ok=0, failed=0, omitted=0, invalid=0;
    const cases=[];
    for (const [i,data] of [...variants()].entries()) {
      for (const width of [361, 816, 1237]) {
        const spec={...data,width,height:360+(i*37)%470,
          reference:0,referenceLabel:['Budget','Annual average','Last year across all regions'][i%3],
          yLabel:i%2?'Reported sales':'',title:i%3?data.title:'',theme:'paper'};
        try {
          const {svg,report} = engine(spec);
          const {errors} = await page.evaluate(inspect,svg);
          if (report.coverage.missingReferenceLabel) omitted++;
          if (errors.length) {
            failed++;
            cases.push({i,width,errors:errors.slice(0,2)});
          } else ok++;
        } catch(e) { if (!String(e).includes('Insufficient plot space')) throw e; invalid++; }
      }
    }
    console.log({ok,failed,omitted,invalid},cases.slice(0,3));
    if (failed || invalid > 1 || (!process.argv[2] && omitted > 3)) process.exitCode = 1;
    fs.writeFileSync(process.argv[3] || 'build/stress-reference.json',JSON.stringify(cases));
  } finally { await b.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
