import {render} from '../build/chartur.mjs';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const inspect=require('./bench-browser.cjs');
const iso=d=>new Date(d*86400000).toISOString().slice(0,10);
let seed=5000703;
const int=n=>(seed=(1664525*seed+1013904223)>>>0)%n;
const samples=[];
for(let i=0;i<1200;i++){
 const start=int(3652050)-719528, span=Math.min(2932896-start,1+int([10,60,366,4000,160000,2000000][i%6]));
 const input={width:320+int(1350),height:370+int(400),locale:i%2?'da':'en',type:'layers',dateX:true,
 categories:[start,start+int(span),start+span].map(iso),series:[{name:'Series',values:[1,5,4]}],
 layers:[{mark:'line',y:'Series'},{mark:'point',y:'Series'}]};
 const {svg,report}=render(input);
 assert.deepEqual(report.xDomain,[start,start+span]);
 const ticks=report.dateTicks;
 assert.equal(ticks[0],input.categories[0]);
 assert.equal(ticks.at(-1),input.categories.at(-1));
 assert.equal(ticks.length,new Set(ticks).size);
 assert.deepEqual([...ticks].sort(),ticks);
 assert(ticks.every(t=>iso(Date.parse(t)/86400000)===t));
 samples.push({svg,input,report});
}
console.log('1200 ordered ISO domains and ticks');
for(const name of ['chromium','firefox','webkit']){
 const b=await require('playwright-core')[name].launch();
 try {
  const page=await b.newPage();
  let errors=0;
  for(let i=0;i<samples.length;i+=7){
   const {svg,input}=samples[i];
   const r=await page.evaluate(inspect,svg);
   if(r.errors.length&&errors++===0) console.log(name,i,input,r.errors.slice(0,2));
  }
  assert.equal(errors,0,name);console.log(name,errors);
 }finally{await b.close()}
}
