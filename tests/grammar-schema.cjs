'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const load = process.env.CHARTUR_SCHEMA_ROOT
  ? require('node:module').createRequire(path.resolve(process.env.CHARTUR_SCHEMA_ROOT, 'package.json'))
  : require;
const Ajv = load('ajv/dist/2020');
const schema = require('../grammar.schema.json');
const gallery = require('../web/grammar-examples.json');
const { createEngine } = require('../engine.cjs');
const build = path.resolve(__dirname, '../build');
const wasm = createEngine(fs.readFileSync(path.join(build, 'chartur.wasm')));
const ajv = new Ajv({ strict: true });
const validate = ajv.compile(schema);
const csvOptions = ajv.getSchema(schema.$id + '#/$defs/csvOptions');

function cli(args, input, success = true) {
  const result = spawnSync(path.join(build, 'chartur'), args, {
    input, encoding: 'utf8', timeout: 15000,
  });
  if (result.error) throw result.error;
  assert.equal(result.status, success ? 0 : 1, result.stderr || input.slice(0, 200));
  if (success) return result.stdout;
  assert.equal(result.stdout, '');
  const { error } = JSON.parse(result.stderr);
  assert.ok(error, 'Expected a JSON diagnostic');
  return error;
}

function inspect(spec, expected) {
  const output = cli(['inspect', '-'], JSON.stringify(spec), expected);
  if (expected) assert.deepEqual(JSON.parse(output), wasm(spec).report);
  else assert.throws(() => wasm(spec), { message: output });
}

const line = { mark: 'line', y: 'Count' };
const point = { mark: 'point', y: 'Count' };
const bar = { mark: 'bar', y: 'Count' };
const rule = { mark: 'rule', value: 3 };
const base = {
  type: 'layers', categories: ['A', 'B', 'C', 'D'],
  series: [{ name: 'Count', values: [2, 4, 3, 5] }],
  layers: [line],
};
const sized = {
  ...base, series: [...base.series, { name: 'Volume', values: [9, 15, 5, 2] }],
  layers: [{ ...point, size: 'Volume' }, line, { ...point, stat: 'mean', size: 'Volume' }],
};
const dated = {
  ...base, dateX: true, categories: ['2023-12-30','2024-01-01','2024-02-29','2024-03-01'],
};
const valid = [
  dated, { ...dated, recipe: 'scatter', layers: [] }, { ...base, dateX: false },
  sized,
  ...schema.examples, ...gallery, base,
  { ...base, categories: undefined, xs: [1, 2, 4, 8], scale: 'log', layers: [point, rule] },
  { ...base, facet: ['Ø', 'Æ', 'Ø', 'Æ'], columns: 1, scale: 'sqrt', locale: 'da' },
  { ...base, layers: [{ ...line, stat: 'rolling', window: 1, dashed: true, color: '#10Aaff' }] },
  { ...base, layers: [bar, { ...line, stat: 'cumulative' }, { ...rule, value: 0 }] },
  { ...base, recipe: 'scatter', xs: [1, 2, 3, 4], layers: [] },
  { ...base, recipe: 'dot', layers: undefined },
];
for (const spec of valid) {
  assert.ok(validate(spec), JSON.stringify(validate.errors));
  inspect(spec, true);
}

const invalid = [
  { dateX: true }, { dateX: 'true' }, { ...dated, xs: [1,2,3,4] },
  { ...dated, layers: [bar] }, { ...dated, recipe: 'line' },
  { ...dated, categories: ['2024-00-01','2024-01-02','2024-01-03','2024-01-04'] },
  { type: 'line' }, { type: undefined }, { layers: undefined }, { layers: [] },
  { layers: Array(9).fill(line) }, { layers: [null] }, { categories: undefined },
  { columns: 0 }, { columns: 5 }, { columns: 2.5 }, { facet: [] }, { facet: [1] },
  { facet: [' '] }, { scale: 'power' }, { xs: [] }, { xs: [null] },
  { scale: 'log', zero: true }, { scale: 'log', layers: [bar] },
  { scale: 'log', layers: [{ mark: 'area', y: 'Count' }] },
  { scale: 'log', layers: [{ ...rule, value: 0 }] },
  { xs: [1, 2, 3, 4], layers: [line, bar] },
  { reference: 1 }, { compact: true }, { highlight: 1 },
  { annotations: [{ row: 0, text: 'Peak' }] }, { referenceLabel: 'Target' },
  { unknown: true }, { y: 'Count' }, { zero: 1 }, { width: 319 }, { height: 1601 },
  { recipe: 'scatter' }, { recipe: 'area', scale: 'log' }, { recipe: 'horizontal' },
  { recipe: 'line', xs: [1, 2, 3, 4] }, { recipe: 'difference' }, { recipe: 'layers' },
  ...[
    {}, { y: 'Count' }, { ...line, mark: 'scatter' }, { ...line, y: '' },
    { mark: 'band', y: 'Count' }, { ...line, y2: 'Count' }, { mark: 'rule' },
    { ...rule, y: 'Count' }, { ...rule, value: 1e13 }, { ...rule, stat: 'mean' },
    { ...line, value: 1 }, { ...line, color: '#abc' }, { ...line, color: '' },
    { ...line, color: '#FF10zp' }, { ...line, color: 'url(#id)' }, { ...line, stat: 'average' },
    { ...line, window: 3 }, { ...line, stat: 'rolling', window: 0 },
    { ...line, stat: 'rolling', window: 10001 }, { ...line, dashed: 1 },
    { ...point, dashed: true }, { ...line, unknown: true },
    { ...point, size: '' }, { ...point, size: 2 }, { ...point, size: '  ' },
    { ...line, size: 'Count' }, { ...rule, size: 'Count' },
  ].map(layer => ({ layers: [layer] })),
].map(overrides => ({ ...base, ...overrides }));
for (const spec of invalid) {
  assert.ok(!validate(spec), JSON.stringify(spec));
  inspect(spec, false);
}

// Array alignment, name bindings, transformed domains and panel cardinality
// require a runtime check, even for structurally valid JSON.
const thirteen = Array.from({ length: 13 }, (_, i) => String(i));
const runtimeOnly = [
  { ...dated, categories: ['1900-02-29', ...dated.categories.slice(1)] },
  { ...base, layers: [{ ...point, size: 'Missing' }] },
  { ...sized, series: [...base.series, { name: 'Volume', values: [9, -1, 5, 2] }] },
  { ...sized, series: [...base.series, { name: 'Volume', values: [0, null, 0, 0] }] },
  { ...sized, layers: [{ ...point, size: 'Count' }, { ...point, size: 'Volume' }] },
  { ...base, facet: ['East'] }, { ...base, xs: [1, 2] },
  { ...base, series: [...base.series, ...base.series] },
  { ...base, layers: [{ ...line, y: 'Unknown' }] },
  { ...base, scale: 'log', layers: [{ ...line, stat: 'change' }] },
  { ...base, series: [...base.series, { name: 'Low', values: [1, 2, 2, 4] }],
    layers: [{ mark: 'band', y: 'Count', y2: 'Low' }] },
  { ...base, facet: thirteen, categories: thirteen, series: [{ name: 'Count', values: thirteen.map(Number) }] },
  { ...base, recipe: 'line', layers: Array(8).fill(point) },
];
for (const spec of runtimeOnly) {
  assert.ok(validate(spec), JSON.stringify(validate.errors));
  inspect(spec, false);
}

const csv = 'day,Count\nMon,3\nTue,8';
const options = { type: 'layers', layers: [bar, rule], x: 'day', y: 'Count' };
assert.ok(csvOptions(options), JSON.stringify(csvOptions.errors));
const expected = wasm(options, csv);
const panelCSV = 'Area,Time,Count,Volume\nEast,1,7,9\nEast,3,8,36\nWest,1,2,4\nWest,4,6,9';
const panelOptions = {
  type: 'layers', facetBy: 'Area', numericX: true, x: 'Time', y: 'Count,Volume',
  layers: [{ ...point, size: 'Volume' }],
};
assert.ok(csvOptions(panelOptions), JSON.stringify(csvOptions.errors));
const panelOutput = wasm(panelOptions, panelCSV);
assert.deepEqual(panelOutput.report.panels.map(p => p.name), ['East', 'West']);
const { sizeScale } = panelOutput.report;
assert.equal(sizeScale.field, 'Volume');
assert.equal(sizeScale.max, 36);
const radii = Array.from(panelOutput.svg.matchAll(/<circle data-row="\d+"[^>]* r="([.\d]+)"/g), m => +m[1]);
assert.equal(radii.length, 4);
for (const [i, size] of [9, 36, 4, 9].entries()) {
  const ideal = Math.sqrt(size / 36) * sizeScale.radius;
  assert.ok(Math.abs(radii[i] - ideal) <= 0.006, 'Wrong shared marker area at row ' + i);
}
const sparse = wasm(panelOptions, panelCSV.replace('7,9', '7,').replace('2,4', '2,0'));
assert.equal(sparse.svg.match(/<circle data-row=/g).length, 2);
assert.ok(sparse.report.warnings.some(w => w.includes('size')));
const dateOptions = require('../examples/grammar/calendar.json');
assert.ok(csvOptions(dateOptions), JSON.stringify(csvOptions.errors));
const invalidOptions = [
  { ...dateOptions, numericX: true }, { ...dateOptions, layers: [bar] },
  base, { ...options, x: 1 }, { ...options, scale: 'log' }, { ...options, numericX: true },
  { ...panelOptions, facet: ['East','West'] }, { ...panelOptions, numericX: 1 },
];
for (const spec of invalidOptions) {
  assert.ok(!csvOptions(spec));
  assert.throws(() => wasm(spec, spec.facetBy ? panelCSV : csv));
}
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chartur-spec-'));
try {
  const settings = path.join(dir, 'options.json');
  const data = path.join(dir, 'rows.csv');
  const json = JSON.stringify(options);
  fs.writeFileSync(settings, json);
  fs.writeFileSync(data, csv);
  const panelData = path.join(dir, 'panels.csv');
  fs.writeFileSync(panelData, panelCSV);
  assert.equal(cli(['render', panelData, '--spec', '-'], JSON.stringify(panelOptions)), panelOutput.svg);
  const input = [data, '--spec', settings];
  const { data: parsedRows, ...report } = expected.report;
  assert.equal(parsedRows.series[0].name, 'Count');
  assert.equal(cli(['render', ...input], ''), expected.svg);
  assert.deepEqual(JSON.parse(cli(['inspect', '-', '--spec', settings], csv)), report);
  assert.deepEqual(JSON.parse(cli(['fit', data, '--spec', '-'], json)), wasm(options, csv, 'fit'));
  assert.equal(cli(['html', ...input], ''), wasm(options, csv, 'html').html);
  assert.match(cli(['render', ...input, '-o', settings], '', false), /--spec/);
  assert.match(cli(['render', ...input, '-o', data], '', false), /input/);
  assert.match(cli(['render', '-', '--spec', settings], '', false), /nonempty CSV/);
  assert.match(cli(['render', ...input, '--type', 'bar'], '', false), /--spec/);
  assert.match(cli(['render', settings, '--spec', settings], '', false), /nonempty CSV/);
  assert.equal(fs.readFileSync(data, 'utf8'), csv);
  assert.equal(fs.readFileSync(settings, 'utf8'), json);
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log('Layer schema passed for ' + valid.length + ' valid charts, ' + invalid.length +
  ' invalid charts, ' + runtimeOnly.length + ' runtime constraints, ' + (invalidOptions.length + 3) +
  ' CSV option sets and all four --spec commands.');
