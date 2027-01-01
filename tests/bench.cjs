'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');
const { createEngine } = require('../engine.cjs');
const suite = new Map([
  ['--stress', 'stress'], ['--annotations', 'annotations'], ['--gallery', 'gallery'], ['--dumbbell', 'dumbbell'],
  ['--difference', 'difference']
]).get(process.argv[2]);
const { datasets, sizes } = require('./cases/' + (suite || 'synthetic') + '.cjs');
const inspect = require('./bench-browser.cjs');
const check = require('./bench-geometry.cjs');

const build = path.resolve(__dirname, '../build');
const wasm = fs.readFileSync(path.join(build, 'chartur.wasm'));
const selected = process.argv[suite ? 3 : 2];

function stats(values) {
  const sorted = values.slice().sort((a, b) => a - b);
  const percentile = p => sorted[Math.ceil(sorted.length * p) - 1];
  return { count: values.length, median: percentile(0.5), p95: percentile(0.95), max: sorted.at(-1) };
}

async function run(page, client, engine, repeat, id, spec) {
  const { type, locale = 'en', theme = 'paper', width, height } = spec;
  const sample = { id, type, locale, theme, width, height, errors: [] };
  try {
    const input = JSON.stringify(spec);
    const start = performance.now();
    const { svg, report } = engine(input);
    sample.renderMs = +(performance.now() - start).toFixed(4);
    sample.svgBytes = Buffer.byteLength(svg);
    sample.warnings = report.warnings;
    if (spec.annotations) {
      sample.requested = spec.annotations.length;
      sample.placed = report.annotationsPlaced;
    }
    const second = repeat(input);
    if (svg !== second.svg || JSON.stringify(report) !== JSON.stringify(second.report)) {
      sample.errors.push('Non-deterministic SVG or report');
    }
    if (/\b(?:NaN|Infinity|undefined)\b/.test(svg)) sample.errors.push('Non-finite or missing SVG value');
    const dom = await page.evaluate(inspect, svg);
    sample.errors.push(...dom.errors);
    if (dom.labels) {
      sample.texts = dom.labels.length;
      sample.contrast = dom.contrast;
      const { nodes } = await client.send('Accessibility.getFullAXTree', { depth: 3 });
      const image = nodes.find(n => n.role.value === 'image' && !n.ignored);
      if (!image?.name?.value.includes(spec.title.trim().replace(/\s+/g, ' '))) sample.errors.push('Missing accessible image name');
      if (dom.desc && ![image?.description?.value, image?.name?.value].some(s => s?.includes(dom.desc.trim().replace(/\s+/g, ' ')))) {
        sample.errors.push('Image description absent from accessibility tree');
      }
      if (suite === 'gallery') {
        for (const role of ['title', 'subtitle']) {
          const shown = dom.labels.filter(label => label.role === role).map(label => label.text).join(' ');
          if (shown !== (spec[role] ?? '')) sample.errors.push('Gallery ' + role + ' incomplete: ' + shown);
        }
      }
      check(spec, svg, report, dom);
    }
  } catch (error) {
    sample.errors.push(error.message);
  }
  return sample;
}

async function main() {
  const inputs = [...datasets()];
  assert.ok(inputs.length > 0, 'No cases');
  const unique = new Set(inputs.map(({ spec }) => JSON.stringify([spec.categories, spec.xs, spec.series])));
  if (!suite) {
    assert.equal(unique.size, inputs.length, 'Duplicate datasets');
    assert.ok(unique.size >= 100);
  }
  if (selected && !inputs.some(d => d.id === selected)) throw new Error('Unknown case ' + selected);
  const engine = createEngine(wasm), repeat = createEngine(wasm);
  const browser = await chromium.launch();
  const samples = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    const client = await page.context().newCDPSession(page);
    await page.route('**/*', route => route.abort());
    for (const { id, spec, sizes: chartSizes = sizes } of inputs) {
      if (selected && selected !== id) continue;
      for (const [width, height] of chartSizes) {
        const sample = await run(page, client, engine, repeat, id, { ...spec, width, height });
        if (sample.errors.length) console.error(id, width, sample.errors.slice(0, 3));
        samples.push(sample);
      }
    }
  } finally {
    await browser.close();
  }
  const timed = samples.filter(s => s.renderMs !== undefined);
  const summary = {
    node: process.version, chromium: browser.version(), wasmBytes: wasm.length,
    datasets: new Set(samples.map(s => s.id)).size, renders: samples.length,
    failed: samples.filter(s => s.errors.length).length,
    warned: samples.filter(s => s.warnings?.length).length,
    texts: samples.reduce((sum, s) => sum + (s.texts || 0), 0),
    minimumContrast: Object.fromEntries(['text', 'marks'].map(group =>
      [group, Math.min(...samples.map(s => s.contrast?.[group] ?? Infinity))])),
    renderMs: stats(timed.map(s => s.renderMs)), svgBytes: stats(timed.map(s => s.svgBytes))
  };
  const boundaries = samples.map(s => s.contrast?.boundary).filter(Number.isFinite);
  if (boundaries.length) summary.minimumContrast.boundary = Math.min(...boundaries);
  if (samples.some(s => s.requested)) {
    summary.requested = samples.reduce((sum, s) => sum + (s.requested || 0), 0);
    summary.placed = samples.reduce((sum, s) => sum + (s.placed || 0), 0);
  }
  const output = path.join(build, 'benchmark' + (suite ? '-' + suite : '') + (selected ? '-case' : '') + '.json');
  fs.writeFileSync(output, JSON.stringify({ summary, samples }, null, 2) + '\n');
  console.log(summary);
  if (summary.failed) process.exitCode = 1;
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
