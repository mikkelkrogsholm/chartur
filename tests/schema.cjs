'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const load = process.env.CHARTUR_SCHEMA_ROOT
  ? require('node:module').createRequire(path.resolve(process.env.CHARTUR_SCHEMA_ROOT, 'package.json'))
  : require;
const Ajv = load('ajv/dist/2020');
const schema = require('../chartur.schema.json');
const gallery = require('../web/examples.json');
const { createEngine } = require('../engine.cjs');
const build = path.resolve(__dirname, '../build');
const wasm = createEngine(fs.readFileSync(path.join(build, 'chartur.wasm')));
const ajv = new Ajv({ strict: true });
const validate = ajv.compile(schema);
const csvOptions = ajv.getSchema(schema.$id + '#/$defs/csvOptions');

function inspect(spec, expected) {
  const result = spawnSync(path.join(build, 'chartur'), ['inspect', '-'], {
    input: JSON.stringify(spec), encoding: 'utf8', timeout: 15000,
  });
  if (result.error) throw result.error;
  assert.equal(result.status, expected ? 0 : 1, result.stderr || JSON.stringify(spec).slice(0, 200));
  if (!expected) assert.ok(JSON.parse(result.stderr).error);
}

const base = { categories: ['A', 'B'], series: [{ name: 'km', values: [-1, 2] }] };
const pair = [...base.series, { name: 'mi', values: [9, 0] }];
const a = { row: 1, text: 'Peak' };
const examples = path.join(__dirname, '../examples');
const cookbook = fs.existsSync(examples) ?
  fs.readdirSync(examples).filter(file => file.endsWith('.json')).map(file => require(path.join(examples, file))) : [];
const positive = [
  ...gallery, ...schema.examples, ...cookbook,
  { ...base, compact: true, title: 'Ærø 🌍', annotations: [a], highlight: 1, referenceLabel: 'Mean', reference: 0 },
  { ...base, type: 'slope', series: pair },
  { ...base, type: 'difference', series: pair },
  { ...base, type: 'scatter', xs: [-1e12, 1e12] },
  { ...base, series: [...pair, { name: 'Empty', values: [null, null] }], referenceLabel: '' },
];
for (const spec of positive) {
  assert.ok(validate(spec), JSON.stringify(validate.errors));
  inspect(spec, true);
}

const negative = [
  { series: [] }, { series: Array(9).fill(base.series[0]) },
  { series: [{ values: [1, 2] }] }, { series: [{ name: ' ', values: [1, 2] }] },
  { series: [{ name: 'n', values: [null, null] }] },
  { series: [{ name: 'n', values: [1, '2'] }] },
  { series: [{ name: 'n', values: [1, -1.1e12] }] },
  { series: [{ name: 'n', values: [1, 2], label: 'extra' }] },
  { series: [{ name: 'n', values: Array(10001).fill(1) }] },
  { categories: [] }, { categories: [' ', 'B'] }, { categories: Array(10001).fill('x') },
  { x: 'x' }, { y: 'y' }, { title: 'a\u0001b' }, { zero: 0 }, { labels: null },
  { locale: 'de' }, { theme: 'other' }, { type: 'unknown' }, { unknown: 1 },
  { width: 319 }, { width: 2401 }, { height: 319 }, { height: 1601 }, { width: 500.5 },
  { unit: 'x'.repeat(65) }, { prefix: 'x'.repeat(65) },
  { type: 'scatter' }, { type: 'scatter', xs: [1, null] }, { xs: [1, 2] },
  { type: 'dumbbell' }, { type: 'difference' },
  { type: 'slope', categories: ['a'], series: [{ name: 'a', values: [1] }] },
  { type: 'slope', highlight: 2 }, { type: 'bar', compact: true },
  { type: 'difference', series: pair, compact: true },
  { type: 'dumbbell', series: pair, annotations: [{ ...a, series: 2 }] },
  { compact: 'true' }, { referenceLabel: 'Baseline' }, { reference: 1.1e12 },
  { highlight: -2 }, { highlight: 10000 }, { annotations: Array(9).fill(a) },
  { annotations: [{ text: 'No row' }] }, { annotations: [{ ...a, series: 8 }] },
  { annotations: [{ ...a, text: '' }] }, { annotations: [{ ...a, text: 'x'.repeat(181) }] },
  { annotations: [{ ...a, extra: true }] },
].map(overrides => ({ ...base, ...overrides }));
negative.push({});
for (const spec of negative) {
  assert.ok(!validate(spec), JSON.stringify(spec).slice(0, 200));
  inspect(spec, false);
}

// These constraints depend on row counts or UTF-8 bytes and belong to the runtime.
const runtimeOnly = [
  { ...base, categories: ['a'] }, { ...base, type: 'scatter', xs: [1] },
  { ...base, annotations: [{ row: 3, text: 'x' }] }, { ...base, highlight: 2 },
  { ...base, prefix: 'ø'.repeat(33) }, { ...base, annotations: [{ row: 0, text: 'ø'.repeat(91) }] },
];
for (const spec of runtimeOnly) {
  assert.ok(validate(spec), JSON.stringify(validate.errors));
  inspect(spec, false);
}

const csv = 'year,km\n2024,2\n2025,5';
for (const options of [{}, { type: 'scatter', x: 'year', y: 'km' }, { compact: true }]) {
  assert.ok(csvOptions(options), JSON.stringify(csvOptions.errors));
  wasm(options, csv);
}
for (const options of [base, { x: 1 }, { y: ['km'] }, { type: 'scatter', compact: true }]) {
  assert.ok(!csvOptions(options));
  assert.throws(() => wasm(options, csv));
}
console.log('Schema checks passed for ' + positive.length + ' valid charts, ' + negative.length +
  ' invalid charts, ' + runtimeOnly.length + ' runtime constraints and 7 CSV option sets.');
