'use strict';
// Recalculate each transformed cell independently for interleaved facets.
const {fixture,derive} = require('./grammar.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const engine=require('../engine.cjs').createEngine(fs.readFileSync('build/chartur.wasm'));
let count=0, derived=0;
for(let seed=0;seed<1000;seed++){
  const spec={...fixture(seed),width:720,height:960};
  const {table,...result}=engine(spec,'','table');
  assert.deepEqual(result,engine(spec));
  const rows=[...table.matchAll(/<tr><th scope="row">([^<]*)<\/th>(.*?)<\/tr>/g)];
  assert.equal(rows.length,spec.categories.length);
  const expected=spec.categories.map((_,i)=>[...(spec.xs?[spec.xs[i]]:[]),...spec.series.map(s=>s.values[i])]);
  for(const name of new Set(spec.facet||[''])){
    const index=spec.categories.map((_,i)=>i).filter(i=>!spec.facet||spec.facet[i]===name);
    const xs=index.map((row,i)=>spec.xs?spec.xs[row]:i);
    const seen=new Set();
    for(const layer of spec.layers){
      if(!layer.stat||seen.has(layer.stat))continue;
      seen.add(layer.stat);
      const get=key=>derive(layer,index.map(i=>spec.series.find(s=>s.name===key).values[i]),xs);
      const a=get(layer.y),b=layer.y2&&get(layer.y2);
      index.forEach((row,i)=>{
        const missing=a[i]==null||(b&&b[i]==null);
        expected[row].push(missing?null:a[i]);
        if(b)expected[row].push(missing?null:b[i]);
        derived+=b?2:1;
      });
    }
  }
  rows.forEach((row,i)=>{
    assert.equal(row[1],spec.categories[i]);
    const cells=[...row[2].matchAll(/<td(?: data-value="([^"]*)" title="[^"]*")?>([^<]*)<\/td>/g)].map(m=>{
      if(!m[1])return m[2];
      assert(m[2].startsWith('≈ '));
      const shown=Number(m[2].slice(2).replace(',','.')),raw=Number(m[1]);
      assert(Math.abs(shown-raw)<=Math.abs(raw)*.0000051+1e-16);
      return m[1];
    });
    if(spec.facet)assert.equal(cells.shift().replaceAll('&amp;','&'),spec.facet[i]);
    assert.equal(cells.length,expected[i].length);
    cells.forEach((cell,j)=>{
      const v=expected[i][j];
      if(v==null)assert.equal(cell,spec.locale==='da'?'Mangler':'Missing');
      else assert(Math.abs(Number(cell.replace(',','.'))-v)<=1e-8*Math.max(1,Math.abs(v)),
        'seed '+seed+' row '+i+' cell '+j+' expected '+v+' read '+cell);
      count++;
    });
  });
}
console.log('1,000 tables',count,'value cells including',derived,'transformed cells');
