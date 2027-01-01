'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const browsers=require('playwright-core');
const render=require('../engine.cjs').createEngine(fs.readFileSync(resolve(__dirname,'../build/chartur.wasm')));

async function run(target) {
  const browser=await browsers[target].launch();
  try {
    const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
    page.setDefaultTimeout(8000);
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.route(/^https?:/i,route=>{errors.push(route.request().url());return route.abort()});
    const pick=i=>page.locator('.example').nth(i).click();
    const mode=k=>page.click('[data-panel='+k+']');
    const axis=k=>page.locator('#'+k+'Axis button');
    const snapshot=()=>page.innerHTML('#chart');
    const points=()=>page.locator('#chart circle[data-row]').evaluateAll(nodes=>nodes.map(n=>+n.getAttribute('cx')));
    const edit=async(label,text)=>{
      const cell=page.locator('[aria-label="'+label+'"]');
      await cell.fill(text);
      await cell.blur();
    };
    const download=async(id)=>{
      const [file]=await Promise.all([page.waitForEvent('download'),page.click('#save'+id)]);
      return fs.readFileSync(await file.path(),'utf8');
    };
    const open=async(name,text,expected='Opened '+name)=>{
      await page.setInputFiles('#file',{name,mimeType:'text/plain',buffer:Buffer.from(text)});
      await page.waitForFunction(msg=>document.getElementById('toast').textContent.includes(msg),expected);
    };

    await page.goto(pathToFileURL(resolve(__dirname,'../Grammar.html')).href);
    await pick(2);
    assert.ok(await page.isHidden('#layerAxis'));
    await pick(3);
    assert.ok(await axis('layer').last().isDisabled());
    await pick(8);
    const calendar=await snapshot(),x=await points();
    assert.ok(x[8]-x[7]>4*(x[1]-x[0]),'Survey gap should span the summer');
    await page.click('.toggle');
    assert.equal(await page.locator('[aria-label=Mark] option[value=bar]').count(),0);
    await axis('layer').first().click();
    const categories=await points();
    assert.ok(Math.abs((categories[8]-categories[7])-(categories[1]-categories[0]))<0.03);
    await page.click('#undo');
    assert.equal(await snapshot(),calendar);
    await page.click('#redo');
    await mode('data');
    await axis('data').last().click();
    assert.equal(await snapshot(),calendar);
    await edit('Row 2 date','2023-02-29');
    assert.match(await page.textContent('#toast'),/row 2/i);
    assert.equal(await page.inputValue('[aria-label="Row 2 date"]'),'2024-01-19');
    assert.equal(await snapshot(),calendar);
    await edit('Row 2 date','2024-02-01');
    assert.ok((await points())[1]>x[1]);
    await edit('Row 2 Reading','3');
    const updated=JSON.parse(await download('JSON'));
    assert.equal(updated.series[0].values[1],3);
    assert.equal(updated.categories[1],'2024-02-01');

    await open('Lake.csv','Day,Temp\n2024-02-28,10\n2024-02-29,13\n2024-03-09,12');
    assert.equal(await axis('layer').first().getAttribute('aria-pressed'),'true');
    await axis('layer').last().click();
    const raw=await download('JSON'),spec=JSON.parse(raw);
    assert.equal(spec.dateX,true);
    assert.deepEqual(spec.categories,['2024-02-28','2024-02-29','2024-03-09']);
    assert.deepEqual(spec.series,[{name:'Temp',values:[10,13,12]}]);
    assert.deepEqual(spec.layers,[{mark:'line',y:'Temp'}]);
    assert.equal(await download('SVG'),render(spec).svg);
    assert.equal(await download('HTML'),render(spec,'','html').html);
    const lake=await snapshot();
    await pick(0);
    await open('Replay.json',raw);
    assert.equal(await snapshot(),lake);
    await open('Bad.csv','Date,A\na,b','Expected a number');
    assert.equal(await snapshot(),lake);
    await open('Dates.tsv','Day\tCount\nTuesday\t8\nFriday\t12');
    const days=await snapshot();
    await axis('layer').last().click();
    assert.equal(await snapshot(),days);
    assert.match(await page.textContent('#toast'),/YYYY-MM-DD/);

    await open('Studio.json',JSON.stringify({...spec,dateX:false,recipe:'line',layers:[{mark:'rule',value:11}]}));
    await axis('layer').last().click();
    const converted=JSON.parse(await download('JSON'));
    assert.equal(converted.recipe,undefined);
    assert.equal(converted.dateX,true);
    assert.deepEqual(converted.layers,[{mark:'line',y:'Temp'},{mark:'rule',value:11}]);
    for(const [recipe,mark] of [['area','area'],['scatter','point']]) {
      const dateX=recipe==='scatter';
      await open(recipe+'.json',JSON.stringify({...spec,recipe,dateX,layers:[]}));
      await axis('layer').nth(dateX?0:1).click();
      await mode('json');
      const result=JSON.parse(await page.inputValue('#source'));
      assert.equal(!!result.dateX,!dateX);
      assert.equal(result.recipe,undefined);
      assert.deepEqual(result.layers,[{mark,y:'Temp'}]);
      await mode('layers');
    }
    await axis('layer').last().click();
    await page.setViewportSize({width:320,height:640});
    await mode('data');
    await axis('data').first().click();
    assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
    assert.ok(await page.locator('#grid').evaluate(grid=>grid.clientHeight>=150),'Mobile data table collapsed');
    assert.equal(await page.inputValue('[aria-label="Row 2 category"]'),'2024-02-29');
    assert.deepEqual(errors,[]);
    console.log(target+' offline calendar spacing, table editing, CSV and TSV, recipes and exports passed');
  } finally {await browser.close()}
}
(async()=>{
  const targets=process.argv.slice(2);
  for(const name of targets.length?targets:['chromium','firefox','webkit']) await run(name);
})().catch(e=>{console.error(e);process.exitCode=1});
