'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const browsers = require('playwright-core');
const { createEngine } = require('../engine.cjs');
const examples = require('../web/examples.json');

const build = path.resolve(__dirname, '../build');
const wasm = createEngine(fs.readFileSync(path.join(build, 'chartur.wasm')));
const layouts = [
  ['narrow', 360, 460], ['medium', 680, 500], ['wide', 1080, 620]
];
const fixtures = [
  ...examples,
  ...require("../web/grammar-examples.json"),
  {
    type: 'scatter', locale: 'da', title: 'Ærø & "Ø" </title><b>tekst</b>',
    prefix: '≈ ', unit: ' <kr.>', xLabel: 'A & B',
    categories: ['A < B', 'Sønderborg', "L'Île", '</th><td>ikke en celle'],
    xs: [-1.125, 0, 1.25, 3.75],
    series: [
      { name: 'Før & efter', values: [null, 1.23456789012345, -0.5, 0] },
      { name: '"Anden" <serie>', values: [-1.25, null, 2.125, 8.75] }
    ]
  },
  {
    type: 'line', title: 'Costs < $10 & rising', xLabel: 'Period & year', prefix: '$', unit: '/day',
    categories: ['A', 'B', 'C', 'D'],
    series: [{ name: 'Daily cost', values: [0.125, null, 9.87654321098765, -3.25] }]
  }
];

function sizes(spec) {
  if (!spec.facet) return layouts;
  const n = new Set(spec.facet).size;
  return layouts.map(([name,w,h])=>{
    const cols = Math.min(spec.columns??2,Math.max(1,Math.floor(w/292)));
    return [name,w,Math.min(1600,Math.max(h,220+220*Math.ceil(n/cols)))];
  });
}

function prepare(spec) {
  const input = JSON.stringify(spec);
  const native = spawnSync(path.join(build, 'chartur'), ['html', '-'], {
    input, encoding: 'utf8', timeout: 15000, maxBuffer: 32 * 1024 * 1024
  });
  if (native.error) throw native.error;
  assert.equal(native.status, 0, native.stderr);
  const { html } = wasm(input, '', 'html');
  assert.ok(html === native.stdout, 'Native/WASM page mismatch: ' + spec.title);
  assert.ok(html === wasm(input, '', 'html').html, 'Nondeterministic HTML');
  for (const [name, width, height] of sizes(spec)) {
    const { svg } = wasm({ ...spec, width, height });
    assert.ok(html.includes('<div class="' + name + '">' + svg + '</div>'), 'Wrong embedded SVG: ' + name);
  }
  return { spec, html };
}

function expectedTable(spec) {
  const da = spec.locale === 'da', scatter = !!spec.xs;
  const label = spec.dateX ? (da ? 'Dato' : 'Date') : (da ? 'Kategori' : 'Category');
  const columns = [scatter ? label : spec.xLabel || label];
  if (spec.facet) columns.push('Facet');
  if (scatter) columns.push(spec.xLabel || 'X');
  columns.push(...spec.series.map(s => s.name));
  const number = n => da ? String(n).replace('.', ',') : String(n);
  const rows = spec.categories.map((category, i) => {
    const row = [category];
    if (spec.facet) row.push(spec.facet[i]);
    if (scatter) row.push(number(spec.xs[i]));
    for (const series of spec.series) {
      const n = series.values[i];
      if (n === null) row.push(da ? 'Mangler' : 'Missing');
      else if(spec.type==='layers' && !spec.recipe && !spec.layers.some(l=>l.y===series.name||l.y2===series.name)) row.push(number(n));
      else row.push((spec.prefix || '') + number(n) + (spec.unit || ''));
    }
    return row;
  });
  return { columns, rows };
}

// Resize a live, script-disabled document across both breakpoints in both
// directions. No reload is allowed between viewport changes.
async function checkLayout(page, width, spec) {
  await page.setViewportSize({ width, height: 900 });
  const result = await page.evaluate(() => {
    const svgs = [...document.querySelectorAll('svg')];
    const visible = svgs.filter(svg => svg.getBoundingClientRect().width > 0);
    const active = visible[0];
    const r = active?.getBoundingClientRect();
    return {
      total: svgs.length, visible: visible.length, layout: active?.parentElement.className,
      box: active?.getAttribute('viewBox'), width: r?.width, height: r?.height,
      canvas: Math.min(document.documentElement.clientWidth, 1280),
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth
    };
  });
  const [name, w, h] = sizes(spec)[width < 610 ? 0 : width < 960 ? 1 : 2];
  assert.equal(result.total, layouts.length);
  assert.equal(result.visible, 1, 'Expected exactly one visible layout');
  assert.equal(result.layout, name, 'Layout at ' + width);
  assert.equal(result.box, '0 0 ' + w + ' ' + h);
  assert.ok(Math.abs(result.width - result.canvas) < 0.1, 'Figure width at ' + width);
  assert.ok(Math.abs(result.height - result.width * h / w) < 0.1, 'Distorted SVG at ' + width);
  assert.ok(!result.overflow, 'Horizontal page overflow at ' + width);
}

async function checkTable(page, spec) {
  assert.equal(await page.title(), spec.title);
  assert.equal(await page.locator('html').getAttribute('lang'), spec.locale || 'en');
  assert.equal(await page.locator('script, iframe, object, img, link, style + b').count(), 0);
  const action = spec.locale === 'da' ? 'Vis data' : 'View data';
  const summary = page.locator('summary');
  const table = page.locator('table');
  assert.equal(await summary.textContent(), action);
  assert.ok(!await table.isVisible());
  await summary.press('Enter');
  assert.ok(await table.isVisible(), 'Table must open by keyboard');
  assert.equal(await table.locator('caption').textContent(), spec.title);
  const data = await table.evaluate(el => ({
    columns: [...el.querySelectorAll('thead th[scope="col"]')].map(c => c.textContent),
    rows: [...el.tBodies[0].rows].map(row => [...row.cells].map(cell => cell.textContent)),
    headings: el.querySelectorAll('tbody th[scope="row"]').length
  }));
  assert.equal(data.headings, spec.categories.length);
  assert.deepEqual({ columns: data.columns, rows: data.rows }, expectedTable(spec));
  assert.equal(await page.locator('section[tabindex="0"]').getAttribute('aria-label'), action);
}

async function run(target, documents) {
  const browser = await browsers[target].launch();
  try {
    const page = await browser.newPage({ javaScriptEnabled: false, offline: true });
    const requests = [];
    page.on('request', r => requests.push(r.url()));
    for (const { spec, html } of documents) {
      try {
        await page.setContent(html);
        for (const width of [320, 609, 610, 959, 960, 1440, 720, 360]) await checkLayout(page, width, spec);
        await checkTable(page, spec);
        await checkLayout(page, 320, spec);
        await page.locator('summary').press('Enter');
        assert.ok(!await page.locator('table').isVisible(), 'Table must close by keyboard');
      } catch (error) {
        throw new Error(target + ' / ' + spec.title + ': ' + error.message, { cause: error });
      }
    }
    assert.deepEqual(requests, [], 'External dependencies');
    console.log(target, browser.version(), documents.length, 'responsive pages passed');
  } finally {
    await browser.close();
  }
}

async function main() {
  const documents = fixtures.map(prepare);
  console.log(documents.length, 'native/WASM page pairs identical');
  const targets = process.argv.slice(2);
  for (const target of targets.length ? targets : ['chromium', 'firefox', 'webkit']) await run(target, documents);
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
