'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const {resolve} = require('node:path');
const {pathToFileURL} = require('node:url');
const browsers = require('playwright-core');
const examples = require('../web/examples.json');
const {createEngine} = require('../engine.cjs');
const render = createEngine(fs.readFileSync(resolve(__dirname,'../build/chartur.wasm')));
const url = pathToFileURL(resolve(__dirname,'../Chartur.html')).href;
const args = process.argv.slice(2);
const targets = args.filter(a => ['chromium','firefox','webkit'].includes(a));

async function download(page,format) {
  await page.click('#export');
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.click('[data-save='+format+']')
  ]);
  assert.ok(file.suggestedFilename().endsWith('.'+format));
  return fs.readFileSync(await file.path());
}
async function ready(page) {
  await page.waitForFunction(() => !document.getElementById('export').disabled
    || !document.getElementById('problem').hidden);
  assert.ok(await page.isEnabled('#export'),await page.textContent('#reason'));
}
async function screenshot(page,target,name) {
  if (args.includes('--screenshots'))
    await page.screenshot({path:resolve(__dirname,'../build/studio-'+target+'-'+name+'.png')});
}
async function checkPNG(page,png,width,height) {
  assert.equal(png.toString('hex',0,8),'89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16),width);
  assert.equal(png.readUInt32BE(20),height);
  const pixels = await page.evaluate(async data => {
    const image = new Image();
    image.src = 'data:image/png;base64,'+data;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d');
    context.drawImage(image,0,0);
    const rgba = context.getImageData(0,0,image.width,image.height).data;
    const colors = new Uint32Array(rgba.buffer);
    return {alpha:rgba[3], drawn:colors.reduce((n,c)=>n+(c!==colors[0]),0)};
  },png.toString('base64'));
  assert.equal(pixels.alpha,255);
  assert.ok(pixels.drawn>1000,'nonempty PNG');
}
async function responsive(page,spec) {
  const html = (await download(page,'html')).toString();
  assert.ok(html === render(spec,'','html').html,'responsive output matches Blood');
  const chart = await page.context().newPage();
  try {
    await chart.setContent(html);
    assert.equal(await chart.locator('script').count(),0);
    assert.equal(await chart.locator('svg').count(),3);
    assert.equal(await chart.locator('table caption').textContent(),spec.title);
    for (const [width,variant] of [[320,'narrow'],[768,'medium'],[1280,'wide']]) {
      await chart.setViewportSize({width,height:700});
      await chart.waitForSelector('.'+variant+' svg:visible');
      assert.equal(await chart.locator('svg:visible').count(),1);
      assert.ok(await chart.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    await chart.click('summary');
    assert.deepEqual(await chart.locator('tbody th[scope=row]').allTextContents(),spec.categories);
    assert.deepEqual(await chart.locator('tbody td').allTextContents(),['12','3.5','15','Missing','4','5']);
  } finally { await chart.close() }
}
async function compact(page) {
  const values = Array.from({length:3000},(_,i)=>i===399?200:i%97);
  const dataset = {
    type:'line',width:360,height:420,categories:values.map((_,i)=>String(i)),
    series:[{name:'Sensor',values}]
  };
  await page.fill('#raw',JSON.stringify(dataset));
  await ready(page);
  await page.click('[data-panel=design]');
  await page.check('[data-field=compact]');
  await ready(page);
  const {report} = render({...dataset,compact:true});
  assert.ok(report.omitted>0);
  assert.equal(report.vertices+report.omitted,values.length);
  assert.ok((await page.textContent('#report')).includes('Omitted'+report.omitted));
  assert.deepEqual(JSON.parse(await page.inputValue('#spec')).series[0].values,values);
  await page.click('[data-type=dot]');
  await ready(page);
  assert.ok(!JSON.parse(await page.inputValue('#spec')).compact);
}
async function fitPlan(page,target) {
  const crowded = {...examples[0],width:360,height:420};
  const {recommended} = render(crowded,'','fit');
  await page.fill('[data-field=width]','360');
  await page.fill('[data-field=height]','420');
  await ready(page);
  await page.click('#warnings');
  await page.waitForSelector('#applySize');
  assert.equal(await page.getAttribute('#chart svg','width'),'360','no silent resizing');
  await screenshot(page,target,'fit');
  await page.click('#applySize');
  await ready(page);
  assert.equal(await page.getAttribute('#chart svg','width'),String(recommended.width));
  assert.equal(await page.getAttribute('#chart svg','height'),String(recommended.height));
  await page.click('#undo');
  await ready(page);
  assert.deepEqual(JSON.parse(await page.inputValue('#spec')),crowded);
  await page.click('#strip [data-sample="0"]');
  await page.click('[data-panel=design]');
}
async function notes(page) {
  const selector = '#chart g[data-series="0"] [data-row="0"]';
  await page.hover(selector);
  assert.match(await page.textContent('#tip'),/Weekdays/);
  await page.click(selector);
  await page.fill('#noteText','Night shift');
  await page.click('#saveNote');
  await ready(page);
  assert.match(await page.textContent('#chart'),/Night shift/);
  // WebKit's protocol box for SVG text can differ from its CSS client rect.
  const label = page.locator('#chart [data-annotation]:has-text("Night shift")');
  const [x,y] = await label.evaluate(node => {
    const rect = node.getBoundingClientRect();
    return [rect.left+rect.width/2,rect.top+rect.height/2];
  });
  await page.mouse.click(x,y);
  await page.fill('#noteText','After midnight');
  await page.click('#saveNote');
  await ready(page);
  assert.match(await page.textContent('#chart'),/After midnight/);
  await page.click('#notes .row:last-child .icon');
  await ready(page);
  assert.doesNotMatch(await page.textContent('#chart'),/After midnight/);
  await page.fill('[data-field=reference]','600');
  await page.fill('[data-field=referenceLabel]','Goal');
  await page.fill('[data-field=xLabel]','Hour');
  await page.fill('[data-field=yLabel]','Bikes');
  await ready(page);
  const text = await page.textContent('#chart');
  for (const word of ['Goal','Hour','Bikes']) assert.ok(text.includes(word),word);
}
async function run(target) {
  const browser = await browsers[target].launch();
  try {
    const context = await browser.newContext({viewport:{width:1440,height:900}, offline:target!=='webkit',acceptDownloads:true});
    const page = await context.newPage();
    context.setDefaultTimeout(15000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    context.on('request', r => { if (/^https?:/.test(r.url())) errors.push(r.url()) });
    // Playwright's WebKit offline flag blocks even file:// navigation.
    await context.route(/^https?:/, route => route.abort());
    await page.goto(url);
    await ready(page);
    await screenshot(page,target,'desktop');
    assert.equal(await page.locator('#strip .sample').count(),examples.length);
    assert.equal(await page.locator('#types button').count(),10);
    assert.equal(await page.locator('#themes button').count(),5);
    assert.equal((await download(page,'svg')).toString(),render(examples[0]).svg);
    await page.click('[data-panel=data]');
    await page.fill('#raw','Month,Sales\nJan,9\nFeb,4');
    await ready(page);
    const pasted = JSON.parse(await page.inputValue('#spec'));
    assert.ok(!pasted.title && !pasted.source && !pasted.annotations,'pasted table starts clean');
    await page.click('#undo');
    await page.click('[data-panel=design]');
    for (const [i,example] of examples.entries()) {
      await page.click('#browse');
      await page.click('#grid [data-sample="'+i+'"]');
      await ready(page);
      const spec = JSON.parse(await page.inputValue('#spec'));
      assert.deepEqual(spec,example,'Gallery keeps exact chart '+i);
      assert.equal(await page.getAttribute('#chart svg','aria-label'),example.title);
    }
    await page.click('#strip [data-sample="0"]');
    await ready(page);
    await fitPlan(page,target);
    await notes(page);
    await page.click('[data-type=slope]');
    await page.waitForSelector('#problem');
    assert.ok(await page.isDisabled('#export'));
    assert.match(await page.textContent('#reason'),/two rows/);
    await page.click('#undo');
    await ready(page);
    await page.click('#redo');
    await page.waitForSelector('#problem');
    await page.click('#undo');
    await page.click('[data-panel=data]');
    await page.fill('#raw','Month;East;West\nMar;3,5;12\nApr;;15\nMay;5;4');
    await ready(page);
    await page.click('#convert');
    await ready(page);
    assert.deepEqual(JSON.parse(await page.inputValue('#raw')).series[0].values,[3.5,null,5]);
    await page.click('#convert');
    await ready(page);
    assert.match(await page.inputValue('#raw'),/Category,East,West/);
    await page.fill('#y','West, East');
    await ready(page);
    await page.click('[data-panel=design]');
    await page.click('[data-type=bar]');
    await page.click('[data-theme=night]');
    const title = 'Ærø & "Ø" <script>alert(1)</script>';
    await page.fill('[data-field=title]',title);
    await page.fill('[data-field=width]','760');
    await page.fill('[data-field=height]','490');
    await ready(page);
    assert.equal(await page.getAttribute('#chart svg','aria-label'),title);
    assert.equal(await page.locator('#chart script').count(),0);
    await page.click('#warnings');
    assert.match(await page.textContent('#messages'),/missing/i);
    assert.match(await page.textContent('#report'),/760 × 490/);
    const json = await download(page,'json');
    const spec = JSON.parse(json);
    assert.equal(spec.title,title);
    assert.equal(spec.theme,'night');
    assert.equal(spec.type,'bar');
    assert.deepEqual(spec.series,[{name:'West',values:[12,15,4]},{name:'East',values:[3.5,null,5]}]);
    assert.deepEqual(spec.categories,['Mar','Apr','May']);
    const svg = await download(page,'svg');
    assert.equal(svg.toString(),render(spec).svg);
    await checkPNG(page,await download(page,'png'),760,490);
    await responsive(page,spec);
    await page.setInputFiles('#file',{name:'saved.json',mimeType:'application/json',buffer:json});
    await page.waitForFunction(() => document.getElementById('raw').value.startsWith('{'));
    await ready(page);
    assert.ok(svg.equals(await download(page,'svg')),'SVG survives JSON round trip');
    await page.fill('#raw','{"categories":');
    await page.waitForSelector('#problem');
    assert.ok(await page.isDisabled('#export'));
    await page.fill('#raw',JSON.stringify(examples[4]));
    await page.waitForSelector('#problem',{state:'hidden'});
    await ready(page);
    await page.click('[data-panel=design]');
    await page.click('[data-type=line]');
    await ready(page);
    await page.click('[data-type=scatter]');
    await ready(page);
    assert.deepEqual(JSON.parse(await page.inputValue('#spec')).xs,examples[4].xs);
    await page.click('#expand');
    await page.click('#zoom');
    assert.equal(Math.round((await page.locator('#proof svg').boundingBox()).width),examples[4].width);
    await page.keyboard.press('Escape');
    await page.waitForSelector('#large',{state:'hidden'});
    await page.setInputFiles('#file',{name:'table.csv',mimeType:'text/csv',buffer:Buffer.from('Month,Sales\nJan,9\nFeb,4')});
    await page.waitForFunction(() => document.getElementById('raw').value.startsWith('Month'));
    await ready(page);
    const clean = JSON.parse(await page.inputValue('#spec'));
    assert.ok(!clean.title && !clean.source,'CSV does not inherit sample metadata');
    assert.deepEqual(clean.series,[{name:'Sales',values:[9,4]}]);
    const probe = [...require('./cases/synthetic.cjs').datasets()].find(d=>d.id==='horizontal-long-da').spec;
    await page.fill('#raw',JSON.stringify({...probe,width:360,height:420}));
    await ready(page);
    assert.equal(await page.getAttribute('#chart svg','lang'),'da');
    assert.match(await page.textContent('#chart'),/Kilde: Testdata/);
    assert.equal(await page.getAttribute('#chart svg','aria-label'),probe.title);
    await screenshot(page,target,'danish');
    await compact(page);
    await page.click('#strip [data-sample="0"]');
    for (const width of [1440,1000,861,860,768,390,320]) {
      await page.setViewportSize({width,height:820});
      await page.waitForFunction(() => {
        const chart = document.getElementById('chart').getBoundingClientRect();
        const canvas = document.getElementById('canvas').getBoundingClientRect();
        return chart.width>0 && chart.width<=canvas.width+1 && chart.height<=canvas.height+1;
      });
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'layout '+width);
    }
    await page.click('#browseMobile');
    await page.click('#grid [data-sample="2"]');
    await ready(page);
    await screenshot(page,target,'mobile');
    await page.click('#expand');
    await page.click('#zoom');
    assert.ok(await page.evaluate(()=>document.getElementById('scroll').scrollWidth>=960));
    await page.keyboard.press('Escape');
    assert.deepEqual(errors,[]);
    console.log(target+': offline studio, gallery, data, design, inspection, exports and responsive layouts passed');
  } finally { await browser.close() }
}
(async () => {
  for (const target of targets.length?targets:['chromium','firefox','webkit']) await run(target);
})().catch(err => { console.error(err); process.exitCode = 1 });
