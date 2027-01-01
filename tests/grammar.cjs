'use strict';

// Run after ./build.sh. Default: 1,000 seeded datasets and direct layer examples,
// all at three widths. Use --quick or --seed 123 to narrow the sweep.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {execFileSync} = require('node:child_process');
const {chromium} = require('playwright-core');
const inspect = require('./bench-browser.cjs');
const {createEngine} = require('../engine.cjs');
const gallery = require('../web/grammar-examples.json').filter(spec=>!spec.recipe);
const build = path.resolve(__dirname, '../build');
const wasm = fs.readFileSync(path.join(build, 'chartur.wasm'));
const render = createEngine(wasm);
const argv = process.argv.slice(2);
const widths = [360, 720, 1200];

function fixture(seed) {
  let state = (seed + 1) * 317;
  function int(limit) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return Math.floor(state / 4294967296 * limit);
  }
  const stat = (mark, name, extra = {}) => ({mark, y:'Readings', stat:name, ...extra});
  const raw = {mark:'point', y:'Readings'};
  const line = {mark:'line', y:'Readings'};
  const trend = stat('line','regression',{dashed:true});
  const band = {mark:'band', y:'Low', y2:'High'};
  const bar = {mark:'bar', y:'Readings'};
  const rolling = stat('line','rolling',{window:2+int(4)});
  const rule = {mark:'rule', value:1+int(10), dashed:true, label:'Target'};
  const cases = [
    [line,raw], [bar,rolling], [raw,trend], [band,line,raw],
    [raw,stat('line','median'),stat('line','mean',{dashed:true})],
    [{...line,mark:'area'},line,rule], [bar,{mark:'bar',y:'High'},line],
    [stat('bar','change'),rule], [stat('line','cumulative'),stat('point','cumulative')],
    [band,rolling,{...rolling,mark:'point'}], [line,raw,rule],
    [raw,trend,stat('line','mean')], [raw,rolling,rule],
    [stat('point','change'),stat('line','change')], [raw,trend,rule],
    [stat('area','cumulative'),stat('line','cumulative')],
    [{...band,stat:'rolling',window:2},line], [band,raw,trend],
    [bar,stat('line','median')], [raw,stat('line','mean'),rule]
  ];
  const kind = seed % cases.length;
  const layers = cases[kind];
  const scale = [10,12,16,19].includes(kind) ? 'log' : int(2) ? 'sqrt' : 'linear';
  const numeric = [2,10,11,14,17].includes(kind);
  const groups = 1+int(4);
  const names = ['West','Nord & Øst','Central','South'].slice(0,groups);
  const categories = [], facet = [], xs = [], readings = [], low = [], high = [];
  const n = 8+int(14);
  const limits = names.map(()=>n-int(3));
  const coords = names.map(()=>int(3));
  // Interleave panels of unequal length so forgetting to reset a running
  // statistic, or treating the groups as contiguous, changes the expected marks.
  for (let j=0; j<n; j++) for (let g=0; g<groups; g++) {
    if (j>=limits[g]) continue;
    facet.push(names[g]);
    categories.push('D'+(j+1));
    coords[g] += (1+int(20))/4;
    xs.push(coords[g]);
    const v = scale==='log' ? 10**(int(7)-3)*(1+int(8)) : (int(200)-100)/2 + g*12;
    const gap = j>=5 && int(8)===0;
    readings.push(gap ? null : v);
    low.push(j===5 && int(5)===0 ? null : scale==='log' ? v/2 : v-5);
    high.push(j===6 && int(5)===0 ? null : scale==='log' ? v*2 : v+7);
  }
  return {
    type:'layers', title:'Daily readings · '+(seed+1), theme:['nordic','ink','paper','bold','night'][int(5)],
    locale:int(2) ? 'da' : 'en', scale, layers, categories,
    ...(groups>1 ? {facet, columns:2} : {}),
    ...(numeric ? {xs} : {}),
    series:[{name:'Readings',values:readings},{name:'Low',values:low},{name:'High',values:high}]
  };
}

// The maximum table shape, layer count and number of panels. Every twelfth
// sample belongs to the same panel and each column has its own gap pattern.
function capacityFixture() {
  const rows=10000;
  const stats=['identity','mean','median','regression','rolling','change','cumulative','rolling'];
  const series=stats.map((_,j)=>({
    name:'Column '+j,
    values:Array.from({length:rows},(_,i)=>(j===7 ? i%223===31 : i*j%11===5) ? null : (i+j)%333-123)
  }));
  return {
    type:'layers',title:'Numerical boundary test',scale:'sqrt',columns:4,series,
    facet:Array.from({length:rows},(_,i)=>'Group '+(i%12)),
    categories:Array.from({length:rows},(_,i)=>String(i)),
    layers:stats.map((stat,j)=>({
      mark:'line',y:series[j].name,stat,...(stat==='rolling' ? {window:j===4 ? 3 : 132} : {})
    }))
  };
}

// A separate statistical oracle for these small, bounded datasets. In
// particular, regression uses raw sums and each window is evaluated afresh.
function derive(layer, values, xs) {
  const valid = values.filter(v=>v!=null);
  const avg = a => a.reduce((s,v)=>s+v,0)/a.length;
  const rows = values.map((_,i)=>i).filter(i=>values[i]!=null);
  if (!valid.length) return values;
  switch (layer.stat || 'identity') {
    case 'identity': return values;
    case 'mean': return values.map(()=>avg(valid));
    case 'median': {
      valid.sort((a,b)=>a-b);
      return values.map(()=>(valid[(valid.length-1)>>1]+valid[valid.length>>1])/2);
    }
    case 'rolling': {
      const n = layer.window ?? 3;
      return values.map((_,i)=>{
        if (i<n-1) return null;
        const window = values.slice(i+1-n,i+1);
        return window.includes(null) ? null : avg(window);
      });
    }
    case 'change': return values.map((v,i)=>v==null || values[i-1]==null ? null : v-values[i-1]);
    case 'cumulative': {
      let total = 0;
      return values.map(v=>v==null ? null : total+=v);
    }
    case 'regression': {
      const mx = avg(rows.map(i=>xs[i])), my = avg(valid);
      const covariance = avg(rows.map(i=>xs[i]*values[i])) - mx*my;
      const variance = avg(rows.map(i=>xs[i]**2)) - mx*mx;
      const slope = variance===0 ? 0 : covariance/variance;
      return xs.map(x=>my+slope*(x-mx));
    }
    default: throw Error('Unsupported statistic '+layer.stat);
  }
}

// Evaluate after tests/bench-browser.cjs has mounted the SVG in Chromium.
// Pull local geometry and the actual transformation matrix from the DOM.
function readPanels() {
  const all = (root, selector) => [...root.querySelectorAll(selector)];
  const matrix = el => {
    const m = el.getCTM();
    return [m.a,m.b,m.c,m.d,m.e,m.f];
  };
  return all(document,'g[data-panel]').map(panel=>({
    index:Number(panel.dataset.panel), matrix:matrix(panel),
    categories:all(panel,'text[data-category]').map(el=>[+el.dataset.category,el.textContent,+el.getAttribute('x')]),
    xTicks:all(panel,'text[data-xtick]').map(el=>[+el.dataset.xtick,el.textContent,+el.getAttribute('x')]),
    ticks:all(panel,'text[data-tick]').map(el=>[+el.dataset.tick,+el.getAttribute('y'),+el.getAttribute('font-size'),el.textContent]),
    layers:all(panel,'g[data-layer]').map(layer=>({
      index:Number(layer.dataset.layer), mark:layer.dataset.mark, matrix:matrix(layer),
      marks:all(layer,'circle[data-row],rect[data-row],path[data-line],path[data-area],path[data-band],path[data-rule]').map(el=>{
        const attr = name => el.getAttribute(name);
        const shape = el.localName;
        const geom = shape==='circle' ? [+attr('cx'),+attr('cy'),+attr('r')] :
          shape==='rect' ? [+attr('x'),+attr('y'),+attr('width'),+attr('height')] : attr('d');
        return {shape,geom,row:Number(el.dataset.row),dash:attr('stroke-dasharray'),
          fill:attr('fill'),stroke:attr('stroke'),matrix:matrix(el)};
      })
    }))
  }));
}

function near(value, expected, what, epsilon=0.035) {
  assert.ok(Number.isFinite(value) && Math.abs(value-expected)<=epsilon, what+': '+value+' vs '+expected);
}

function checkPath(d, expected) {
  const tokens = d.match(/[MLHZ]|-?(?:\d*\.)?\d+(?:e[+-]?\d+)?/gi) || [];
  assert.equal(tokens.join(''),d.replace(/[\s,]/g,''),'Unsupported path syntax');
  let i=0;
  for (const [command, ...coords] of expected) {
    assert.equal(tokens[i++],command,'Path command '+(i-1));
    for (const coordinate of coords) near(Number(tokens[i++]),coordinate,'Path coordinate '+(i-1));
  }
  assert.equal(tokens.length,i,'Unexpected extra path data');
}

function checkPanels(spec, report, panels) {
  const day=label=>Date.parse(label+'T00:00:00Z')/86400000;
  const coords=spec.dateX ? spec.categories.map(day) : spec.xs;
  if(spec.dateX) {
    assert.equal(report.dateX,true);
    assert.deepEqual(report.xDomain,[Math.min(...coords),Math.max(...coords)]);
  }
  assert.equal(report.scale,spec.scale || 'linear');
  assert.equal(report.width,spec.width);
  assert.equal(report.height,spec.height);
  const names = [...new Set(spec.facet || [''])];
  assert.equal(report.rows,spec.categories.length);
  assert.equal(report.series,spec.series.length);
  const missing=spec.series.reduce((k,s)=>k+s.values.filter(v=>v==null).length,0);
  assert.equal(report.missing,missing);
  assert.equal(report.marks,report.rows*report.series-missing);
  assert.equal(report.coverage.visibleCategories,panels.reduce((k,p)=>k+p.categories.length,0));
  assert.equal(report.coverage.totalCategories,coords ? 0 : report.rows);
  assert.equal(panels.length,names.length);
  assert.equal(report.panels.length,names.length);
  const [lo,hi] = report.domain;
  const project = v => report.scale==='log' ? Math.log10(v) :
    report.scale==='sqrt' ? Math.sign(v)*Math.sqrt(Math.abs(v)) : v;
  assert.ok(Number.isFinite(project(lo)) && Number.isFinite(project(hi)) && lo<hi,'Invalid domain');
  const bars = spec.layers.filter(l=>l.mark==='bar').length;
  const boxes = [];
  let checked=0;
  for (const [p,panel] of panels.entries()) {
    const name=names[p], info=report.panels[p], plot=info.plot;
    const rows = spec.categories.map((_,i)=>i).filter(i=>!spec.facet || spec.facet[i]===name);
    assert.equal(panel.index,p);
    assert.equal(info.name,name);
    assert.equal(info.rows,rows.length);
    assert.equal(panel.layers.length,spec.layers.length);
    assert.equal(info.layers.length,spec.layers.length);
    const origin = [1,0,0,1,info.x,info.y];
    panel.matrix.forEach((v,i)=>near(v,origin[i],'Panel transform'));
    const left = info.x+plot.x, top = info.y+plot.y;
    const right = left+plot.width, bottom = top+plot.height;
    assert.ok(plot.width>0 && plot.height>0 && left>=-0.01 && top>=-0.01 &&
      right<=report.width+0.01 && bottom<=report.height+0.01,'Plot outside frame');
    for (const box of boxes) {
      assert.ok(box.right<=left || box.left>=right || box.bottom<=top || box.top>=bottom,'Panels overlap');
    }
    boxes.push({left,top,right,bottom});
    const xs=rows.map((r,i)=>coords ? coords[r] : i);
    const x=i=>{
      const t=coords ? (xs[i]-report.xDomain[0])/(report.xDomain[1]-report.xDomain[0]) :
        bars || rows.length===1 ? (i+0.5)/rows.length : i/(rows.length-1);
      assert.ok(t>=-1e-8 && t<=1.00000001,'X value outside domain');
      return plot.x+plot.width*t;
    };
    const y=v=>{
      const t=(project(v)-project(lo))/(project(hi)-project(lo));
      assert.ok(t>=-1e-8 && t<=1.00000001,'Y value outside domain '+v+' in '+report.domain);
      return plot.y+plot.height*(1-t);
    };
    assert.ok(panel.ticks.length>=2,'Insufficient y ticks');
    assert.equal(new Set(panel.ticks.map(t=>t[3])).size,panel.ticks.length,'Duplicate y labels');
    assert.deepEqual(panel.ticks.map(t=>t[0]),report.ticks,'Y tick report');
    if (coords) {
      assert.ok(panel.xTicks.length>=2,'Insufficient x ticks');
      assert.equal(new Set(panel.xTicks.map(t=>t[1])).size,panel.xTicks.length,'Duplicate x labels');
      if(spec.dateX) {
        assert.deepEqual(panel.xTicks.map(t=>t[1]),report.dateTicks);
        assert.deepEqual(panel.xTicks.map(t=>t[0]),report.dateTicks.map(day));
      }
      const [a,b]=report.xDomain;
      for (const [tick,,anchor] of panel.xTicks) near(anchor,plot.x+plot.width*(tick-a)/(b-a),'X tick');
    } else {
      assert.ok(panel.categories.length,'No visible categories');
      for (const [i,text,anchor] of panel.categories) {
        assert.equal(text,spec.categories[rows[i]],'Wrong category label');
        near(anchor,x(i),'Category position');
      }
    }
    for (const [tick,baseline,size] of panel.ticks) near(baseline,y(tick)+size*0.33,'Y tick',0.5);
    let barIndex=0;
    for (const [j,layer] of spec.layers.entries()) {
      const actual=panel.layers[j], meta=info.layers[j];
      assert.equal(actual.index,j);
      assert.equal(actual.mark,layer.mark);
      assert.equal(meta.mark,layer.mark);
      assert.equal(meta.stat,layer.stat || 'identity');
      assert.deepEqual(actual.matrix,panel.matrix);
      for (const shape of actual.marks) {
        assert.deepEqual(shape.matrix,panel.matrix);
        if (layer.color) {
          const attr = ['rule','line'].includes(layer.mark) && shape.shape==='path' ? shape.stroke : shape.fill;
          assert.equal(attr.toLowerCase(),layer.color.toLowerCase(),'Layer color');
        }
        if (layer.dashed && shape.shape==='path') assert.ok(shape.dash,'Expected dashes');
      }
      if (layer.mark==='rule') {
        assert.equal(meta.count,1);
        assert.equal(actual.marks.length,1);
        checkPath(actual.marks[0].geom,[['M',plot.x,y(layer.value)],['H',plot.x+plot.width]]);
        checked++;
        continue;
      }
      const series=key=>derive(layer,rows.map(r=>spec.series.find(s=>s.name===key).values[r]),xs);
      const values=series(layer.y), other=layer.y2 && series(layer.y2);
      const visible=i=>values[i]!=null && (!other || other[i]!=null);
      const ids=values.map((_,i)=>i).filter(visible);
      assert.equal(meta.count,ids.length);
      checked+=ids.length;
      if (layer.mark==='point' || layer.mark==='bar') {
        assert.equal(actual.marks.length,ids.length);
        for (const [k,i] of ids.entries()) {
          const shape=actual.marks[k], [a,b,c,h]=shape.geom;
          assert.equal(shape.row,i);
          if (layer.mark==='point') {
            assert.equal(shape.shape,'circle');
            assert.ok(c>0);
            near(a,x(i),'Point x');
            near(b,y(values[i]),'Point y');
          } else {
            assert.equal(shape.shape,'rect');
            assert.ok(c>0 && h>=0 && c*bars<=plot.width/rows.length+0.01);
            near(a,x(i)+(barIndex-bars/2)*c,'Bar x',0.06);
            near(b,Math.min(y(0),y(values[i])),'Bar y');
            near(h,Math.abs(y(0)-y(values[i])),'Bar height');
          }
        }
        if (layer.mark==='bar') barIndex++;
        continue;
      }
      // Build the expected commands from continuous runs. A gap requires
      // starting a new path and closing each area/ribbon independently.
      const expected=[], runs=[];
      for (const i of ids) {
        if (!visible(i-1)) runs.push([]);
        runs.at(-1).push(i);
      }
      for (const run of runs) {
        if (layer.mark==='area') expected.push(['M',x(run[0]),y(0)]);
        for (const i of run) {
          const start=i===run[0] && layer.mark!=='area';
          expected.push([start?'M':'L',x(i),y(values[i])]);
        }
        if (layer.mark==='area') expected.push(['L',x(run.at(-1)),y(0)],['Z']);
        if (layer.mark==='band') {
          for (const i of [...run].reverse()) expected.push(['L',x(i),y(other[i])]);
          expected.push(['Z']);
        }
        if (layer.mark==='line' && run.length===1) {
          const i=run[0], dot=actual.marks.find(s=>s.row===i && s.shape==='circle');
          assert.ok(dot && dot.geom[2]>0,'Isolated reading has no marker');
          near(dot.geom[0],x(i),'Isolated x');
          near(dot.geom[1],y(values[i]),'Isolated y');
        }
      }
      const paths=actual.marks.filter(s=>s.shape==='path');
      checkPath(paths.map(s=>s.geom).join(''),expected);
    }
  }
  assert.equal(checked,report.layerValues);
  return checked;
}

function native(action, input) {
  return execFileSync(path.join(build,'chartur'),[action,'-'],{input,encoding:'utf8',timeout:15000,maxBuffer:32*1024*1024});
}

async function verify(page,spec,sample) {
  const input=JSON.stringify(spec);
  const started=performance.now();
  const {svg,report}=render(input);
  sample.ms=+(performance.now()-started).toFixed(4);
  sample.bytes=Buffer.byteLength(svg);
  sample.warnings=report.warnings.length;
  sample.warningTypes=[...new Set(report.warnings.map(message=>message.replace(/\d+/g,'#')))];
  assert.equal(report.bytes,sample.bytes);
  assert.doesNotMatch(svg,/\b(?:NaN|Infinity|undefined)\b/);
  assert.ok(render(input).svg===svg,'Non-deterministic SVG');
  assert.ok(native('render',input)===svg,'Native/WebAssembly SVG mismatch');
  assert.deepEqual(JSON.parse(native('inspect',input)),report);
  const result=await page.evaluate(inspect,{svg,textOnly:true});
  sample.texts=result.texts;
  sample.errors.push(...result.errors);
  const panels=await page.evaluate(readPanels);
  sample.panels=panels.length;
  sample.layerValues=checkPanels(spec,report,panels);
}

function stats(values) {
  values.sort((a,b)=>a-b);
  return {median:values[Math.ceil(values.length*.5)-1],p95:values[Math.ceil(values.length*.95)-1],max:values.at(-1)};
}

async function main() {
  const capacity=argv.includes('--capacity'), quick=argv.includes('--quick');
  const index=argv.indexOf('--seed');
  const one=index>=0;
  const seeds=capacity ? [] : one ? [Number(argv[index+1])] : Array.from({length:quick?20:1000},(_,i)=>i);
  if (one) assert.ok(Number.isInteger(seeds[0]) && seeds[0]>=0,'--seed requires a nonnegative integer');
  const inputs=seeds.map(seed=>({id:'seed-'+seed,spec:fixture(seed)}));
  if (capacity) inputs.push({id:'capacity',spec:capacityFixture()});
  else if (!one) gallery.forEach((spec,i)=>inputs.push({id:'example-'+i,spec}));
  const unique=new Set(inputs.map(({spec:s})=>JSON.stringify([s.series,s.xs,s.facet])));
  assert.equal(unique.size,inputs.length,'Dataset repeated');
  const browser=await chromium.launch();
  const samples=[];
  try {
    const page=await browser.newPage({viewport:{width:1400,height:1600}});
    await page.route('**/*',route=>route.abort());
    for (const {id,spec} of inputs) for (const width of capacity ? [1800] : widths) {
      const groups=new Set(spec.facet || ['']).size;
      const cols=width===360 ? 1 : Math.min(groups,spec.columns || 2);
      const height=capacity ? 1500 : Math.max(width===360?480:width===720?530:660,230+Math.ceil(groups/cols)*206);
      const sample={id,width,height,errors:[]};
      samples.push(sample);
      try {
        await verify(page,{...spec,width,height},sample);
      } catch (e) { sample.errors.push(e.message.slice(0,350)); }
      if (sample.errors.length && samples.filter(s=>s.errors.length).length<=12) console.error(sample);
    }
  } finally { await browser.close(); }
  const total=field=>samples.reduce((sum,sample)=>sum+(sample[field]||0),0);
  const warningCharts={};
  for (const sample of samples) for (const message of sample.warningTypes || []) {
    warningCharts[message]=(warningCharts[message] || 0)+1;
  }
  const summary={node:process.version,chromium:browser.version(),wasmBytes:wasm.length,
    wasmSha256:createHash('sha256').update(wasm).digest('hex'),warningCharts,
    generated:capacity?1:seeds.length,gallery:capacity?0:inputs.length-seeds.length,renders:samples.length,panels:total('panels'),
    layerValues:total('layerValues'),texts:total('texts'),warned:samples.filter(s=>s.warnings).length,
    failed:samples.filter(s=>s.errors.length).length,
    renderMs:stats(samples.filter(s=>s.ms!=null).map(s=>s.ms)),svgBytes:stats(samples.filter(s=>s.bytes).map(s=>s.bytes))};
  const name=capacity?'grammar-capacity':one?'grammar-case':quick?'grammar-quick':'grammar-benchmark';
  fs.writeFileSync(path.join(build,name+'.json'),JSON.stringify({summary,samples,...(one ? {input:inputs[0].spec} : {})},null,2)+'\n');
  console.log(summary);
  assert.equal(summary.failed,0,'See build/'+name+'.json');
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={fixture,derive};
