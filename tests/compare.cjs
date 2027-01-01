'use strict';

// Install the pinned benchmark packages in a temporary directory, then run
// CHARTUR_COMPARE_ROOT=/path/to/temp node tests/compare.cjs
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const load = process.env.CHARTUR_COMPARE_ROOT
  ? require('node:module').createRequire(path.resolve(process.env.CHARTUR_COMPARE_ROOT, 'package.json'))
  : require;
const { chromium } = load('playwright-core');
const { datasets, sizes } = require('./cases/synthetic.cjs');
const measure = require('./compare-browser.cjs');
const omitTitles = process.argv.includes('--no-axis-titles');
const project = path.resolve(__dirname, '..');

function packageInfo(name) {
  let dir = path.dirname(load.resolve(name));
  while (dir !== path.dirname(dir)) {
    const file = path.join(dir, 'package.json');
    if (fs.existsSync(file)) {
      const { name: found, version } = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (name === found) return { dir, version };
    }
    dir = path.dirname(dir);
  }
  throw Error('Cannot locate package ' + name);
}

function stats(xs) {
  const sorted = xs.slice().sort((a, b) => a - b);
  const p = q => sorted[Math.ceil(sorted.length * q) - 1];
  return { median: p(0.5), p95: p(0.95) };
}

function summarize(samples) {
  return Object.fromEntries(Object.keys(samples[0].results).map(name => {
    const rows = samples.map(s => s.results[name]);
    const sum = key => rows.reduce((total, row) => total + row[key], 0);
    return [name, {
      renders: rows.length, svgBytes: stats(rows.map(r => r.svgBytes)),
      ms: stats(rows.map(r => stats(r.ms).median)),
      sizeMismatch: rows.filter((r, i) => r.actualSize[0] !== samples[i].width ||
        r.actualSize[1] !== samples[i].height).length,
      overlapCharts: rows.filter(r => r.collisions).length,
      overflowCharts: rows.filter(r => r.overflow).length,
      texts: sum('texts'), overlapPairs: sum('collisions'), outsideTexts: sum('overflow'),
      categories: [sum('exactCategories'), sum('categoryCount')],
      clearCategories: sum('clearCategories'),
    }];
  }));
}

async function main() {
  const sources = {
    d3: 'dist/d3.min.js', '@observablehq/plot': 'dist/plot.umd.min.js',
    vega: 'build/vega.min.js', 'vega-lite': 'build/vega-lite.min.js'
  };
  const wasm = fs.readFileSync(path.join(project, 'build/chartur.wasm'));
  const browser = await chromium.launch();
  const environment = {
    omitTitles, node: process.version, platform: process.platform, arch: process.arch,
    chromium: browser.version(), playwright: packageInfo('playwright-core').version,
    wasmSHA256: crypto.createHash('sha256').update(wasm).digest('hex'),
    corpusSHA256: crypto.createHash('sha256').update(fs.readFileSync(require.resolve('./cases/synthetic.cjs'))).digest('hex'),
  };
  const samples = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, locale: 'en-US' });
    // Local synthetic page, isolated for high-resolution performance.now().
    await page.route('**/*', route => route.request().url() === 'http://localhost/' ?
      route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>',
        headers: { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' } })
      : route.abort());
    await page.goto('http://localhost/');
    environment.isolated = await page.evaluate(() => crossOriginIsolated);
    for (const [name, script] of Object.entries(sources)) {
      const { dir, version } = packageInfo(name);
      environment[name] = version;
      await page.addScriptTag({ path: path.join(dir, script) });
    }
    await page.addScriptTag({ path: path.join(project, 'engine.cjs') });
    await page.evaluate(base64 => {
      window.chartur = createEngine(Uint8Array.from(atob(base64), c => c.charCodeAt(0)));
    }, wasm.toString('base64'));
    for (const { id, spec } of datasets()) {
      const { type, categories, series, xs } = spec;
      if (!['line', 'scatter', 'stacked'].includes(type)) continue;
      for (const [width, height] of sizes) {
        const input = { type, categories, series, width, height, ...(xs && { xs }) };
        const results = await page.evaluate(measure, { spec: input, offset: samples.length, omitTitles });
        samples.push({ id, type, width, height, results });
      }
    }
  } finally {
    await browser.close();
  }
  const summary = summarize(samples);
  const byWidth = Object.fromEntries(sizes.map(([w]) => [w, summarize(samples.filter(s => s.width === w))]));
  const byType = Object.fromEntries([...new Set(samples.map(s => s.type))].map(type =>
    [type, summarize(samples.filter(s => s.type === type))]));
  const output = { environment, summary, byWidth, byType, samples };
  const file = omitTitles ? 'comparison-no-axis-titles.json' : 'comparison.json';
  fs.writeFileSync(path.join(project, 'build', file), JSON.stringify(output, null, 2) + '\n');
  console.log(environment, summary);
}
main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
