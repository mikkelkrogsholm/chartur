'use strict';

// Run after building both targets. No browser or third-party packages required.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createEngine } = require('../engine.cjs');
const examples = require('../web/examples.json');

const build = path.resolve(__dirname, '../build');
const binary = process.argv[2] || path.join(build, 'chartur');
const wasm = createEngine(fs.readFileSync(process.argv[3] || path.join(build, 'chartur.wasm')));

function native(command, input, flags = [], expected = 0) {
  const result = spawnSync(binary, [command, '-', ...flags], {
    input, encoding: 'utf8', timeout: 15000, maxBuffer: 32 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  assert.equal(result.status, expected, result.stderr || result.signal || command);
  if (expected) {
    assert.equal(result.stdout, '');
    const { error } = JSON.parse(result.stderr);
    assert.ok(typeof error === 'string' && error.length);
    return error;
  }
  assert.equal(result.stderr, '');
  return result.stdout;
}

function compare(input, rendered, flags = []) {
  const { data, ...report } = rendered.report;
  const svg = native('render', input, flags);
  assert.ok(rendered.svg === svg, 'Native and WebAssembly SVG differ');
  assert.equal(Buffer.byteLength(svg), report.bytes);
  assert.deepEqual(JSON.parse(native('inspect', input, flags)), report);
  assert.doesNotMatch(svg, /\b(?:NaN|Infinity|undefined)\b/);
  return data;
}

for (const spec of examples) compare(JSON.stringify(spec), wasm(spec));

const unicode = {
  title: 'Ærø & "Ø" <3', categories: ['東京', 'Zürich', '🌍'],
  series: [{ name: 'A & B', values: [-1e12, null, 1e12] }],
};
const escaped = wasm(unicode);
compare(JSON.stringify(unicode), escaped);
assert.ok(escaped.svg.includes('Ærø &amp; &quot;Ø&quot; &lt;3'));

const csv = '\ufeffX;A;B\r\n1;2,5;3\r\n2;;9\r\n';
const chartTypes = ['line', 'bar', 'area', 'stacked', 'scatter', 'horizontal', 'slope', 'dot', 'dumbbell', 'difference'];
for (const type of chartTypes) {
  const rendered = wasm({ type }, csv);
  const data = compare(csv, rendered, ['--type', type]);
  assert.deepEqual(data.series[0].values, [2.5, null]);
  assert.ok(wasm({ type, ...data }).svg === rendered.svg, type + ' CSV round trip');
}

const large = 'x,y\n' + 'a,1\n'.repeat(10000);
compare(large, wasm({}, large));
const invalid = [
  '{', '{"width":-1}', '{"series":[]}', '{"type":"line","type":"bar"}',
  '{"categories":["A"],"series":[{"name":"km","values":[1e500]}]}',
  '{"categories":["A"],"series":[{"name":"km","values":[1e-500]}]}',
  JSON.stringify({ ...unicode, title: 'invalid\u0001text' }),
  'x,y\na,', 'x,y\na,NaN', 'x,y\na,-Infinity', 'x,y\na,1.2.3', 'x,y\n"a,1',
  'x,y\na,1\nb', 'x,y\na,1e13', 'x,y\na,1e-500', 'x,x\na,1', large + 'b,1',
];
for (const input of invalid) {
  const error = native('inspect', input, [], 1);
  assert.throws(() => input.startsWith('{') ? wasm(input) : wasm({}, input),
    e => e.message === error);
}
assert.throws(() => wasm(' '.repeat(4194305)), /4 MiB/);
assert.match(native('inspect', ' '.repeat(4194305), [], 1), /4 MiB/);
console.log('Native and WebAssembly agree on ' + examples.length +
  ' examples, Unicode, ' + chartTypes.length + ' CSV round trips, row limits and ' + invalid.length + ' invalid inputs.');
