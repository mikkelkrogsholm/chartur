// Build an offline story. Only Chartur draws the figures.
'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const render = require('../../engine.cjs').createEngine(fs.readFileSync('build/chartur.wasm'));
const csv = fs.readFileSync('examples/grammar/reversal.csv','utf8');
const steps = [
  ['The observations','Each dot represents one student. Where would you draw a line through all sixteen scores?'],
  ['The overall trend','Across the whole class, students who spent longer studying tended to score lower. What happens when we separate the two exams?'],
  ['The reversal','Within each exam, longer study time goes with higher scores. The advanced group studied longer and scored lower overall. Combining the exams reverses the association.']
];
const points = {mark:'point',y:'Score',color:'#00695F'};
const fit = {mark:'line',y:'Score',stat:'regression',label:'Linear fit',color:'#B63B1A',dashed:true};
const variants = steps.map(([title],index) => [360,660,1040].map(width => {
  const options = {type:'layers',title, x:'Hours',numericX:true,xLabel:'Study time in hours',unit:'%',
    width,height:width===360 && index===2 ? 630 : width===360 ? 380 : 465,
    layers:index?[points,fit]:[points],...(index===2 ? {facetBy:'Format',columns:2} : {})};
  // Remove the exam column when pooling rows. CSV series must be numeric.
  const source = index===2 ? csv : csv.replace(/^[^,\n]+,/gm,'');
  const {svg,report} = render(options,source);
  const {facetBy,x,numericX,...display} = options;
  const spec = {...display,...report.data};
  assert.equal(execFileSync('build/chartur',['render','-'],{input:JSON.stringify(spec),encoding:'utf8'}),svg);
  return {svg,spec};
}));
const rows = csv.trim().split('\n').slice(1).map(row=>row.split(','));
const sign = group => Math.sign(group.reduce((sum,[,x,y])=>sum+x*y,0)*group.length -
  group.reduce((sum,[,x])=>sum+Number(x),0)*group.reduce((sum,[,,y])=>sum+Number(y),0));
assert.deepEqual([sign(rows),...['Introductory','Advanced'].map(key=>sign(rows.filter(row=>row[0]===key)))],[-1,1,1]);
const template = fs.readFileSync('examples/grammar/story.html.in','utf8');
fs.writeFileSync('Reversal.html',template.replace('/*FIGURES*/',()=>JSON.stringify({steps,variants}).replaceAll('<','\\u003c')));
console.log('Reversal story passed. Nine native and WASM views agree.');
