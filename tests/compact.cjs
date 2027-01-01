'use strict';

// End-to-end test of the actual SVG commands, independent of the Blood mask.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { performance } = require('node:perf_hooks');
const { createEngine } = require('../engine.cjs');
const build = path.resolve(__dirname, '../build');
const binary = process.argv[2] || path.join(build, 'chartur');
const wasm = createEngine(fs.readFileSync(process.argv[3] || path.join(build, 'chartur.wasm')));

const n = 10000;
const categories = Array.from({ length: n }, (_, i) => String(i));
const series = [0, 1].map(j => {
  const values = categories.map((_, i) => (i * (19 + j * 12) + j * 7) % 161 - 80);
  values.fill(null, 375 + j, 428 + j);
  values[4999] = values[5001] = null;
  values[5000] = 720;
  values[9301 + j] = null;
  values[3900] = j === 0 ? 5000 : -3100;
  values[3901] = j === 0 ? -4000 : 2900;
  values[7777] = values[8777] = 0;
  return { name: j ? 'East' : 'West', values };
});
const chart = {
  width: 960, height: 560, series, categories, highlight: 8777,
  annotations: [{ row: 7777, series: 1, text: 'Checkpoint' }],
};

function native(command, input) {
  const result = spawnSync(binary, [command, '-'], {
    input, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, timeout: 30000,
  });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

function readPath(svg, attr, seriesIndex) {
  const d = svg.split(attr + '="' + seriesIndex + '" d="')[1].split('"')[0];
  const runs = [];
  let end = 0;
  for (const token of d.matchAll(/([ML])(-?[0-9.]+) (-?[0-9.]+)|Z/g)) {
    assert.equal(token.index, end, 'Unexpected SVG command');
    end += token[0].length;
    if (token[1] === 'M') runs.push([]);
    runs.at(-1).push(token[0] === 'Z' ? 'Z' : [+token[2], +token[3]]);
  }
  assert.equal(end, d.length);
  return runs;
}

function verify({ svg, report }, type, compact) {
  const { plot, domain: [lo, hi] } = report;
  const y = value => plot.y + plot.height * (1 - (value - lo) / (hi - lo));
  const columns = Math.floor(plot.width);
  let count = 0;
  for (const [j, { values }] of series.entries()) {
    // Identify each contiguous run from raw data, then group its observations
    // by x pixel. Neither expected indices nor coordinates come from a mask.
    const expected = [];
    for (const [i, value] of values.entries()) {
      if (value === null) continue;
      if (!i || values[i - 1] === null) expected.push([]);
      expected.at(-1).push(i);
    }
    const lines = readPath(svg, 'data-line', j);
    const fills = type === 'area' ? readPath(svg, 'data-area', j) : null;
    assert.equal(lines.length, expected.length, 'Lost or bridged a gap');
    if (fills) assert.equal(fills.length, lines.length);
    for (const [k, line] of lines.entries()) {
      const source = expected[k];
      const rows = line.map(([x, v]) => {
        const i = Math.round((x - plot.x) * (n - 1) / plot.width);
        assert.ok(i >= source[0] && i <= source.at(-1));
        assert.ok(Math.abs(x - (plot.x + i * plot.width / (n - 1))) < 0.03);
        assert.ok(Math.abs(v - y(values[i])) < 0.03);
        return i;
      });
      count += rows.length;
      assert.equal(rows[0], source[0]);
      assert.equal(rows.at(-1), source.at(-1));
      assert.ok(rows.every((r, i) => i === 0 || r > rows[i - 1]));
      if (!compact) assert.deepEqual(rows, source);
      const kept = new Set(rows);
      const groups = Map.groupBy(source, i => Math.min(columns - 1, Math.floor(i * columns / (n - 1))));
      for (const bucket of groups.values()) {
        const original = bucket.map(i => values[i]);
        const actual = bucket.filter(i => kept.has(i)).map(i => values[i]);
        assert.equal(Math.min(...actual), Math.min(...original));
        assert.equal(Math.max(...actual), Math.max(...original));
      }
      for (const i of [3900, 3901, 5000, 8777, ...(j ? [7777] : [])]) {
        if (source.includes(i)) assert.ok(kept.has(i), 'Omitted pinned row or spike ' + i);
      }
      if (fills) {
        const fill = fills[k];
        assert.equal(fill.at(-1), 'Z');
        assert.deepEqual(fill.slice(1, -2), line);
        assert.equal(fill[0][0], line[0][0]);
        assert.equal(fill.at(-2)[0], line.at(-1)[0]);
        assert.ok(Math.abs(fill[0][1] - y(0)) < 0.03);
        assert.ok(Math.abs(fill.at(-2)[1] - y(0)) < 0.03);
      }
    }
  }
  assert.equal(report.rows, n);
  assert.equal(report.missing, 112);
  assert.equal(report.marks, 2 * n - 112);
  assert.equal(count, report.vertices);
  assert.equal(count + report.omitted, report.marks);
  assert.equal(report.bytes, Buffer.byteLength(svg));
}

function medianMs(render) {
  const times = [];
  for (let i = 0; i < 5; i++) {
    const start = performance.now();
    render();
    times.push(performance.now() - start);
  }
  return +times.sort((a, b) => a - b)[2].toFixed(2);
}

const results = [];
for (const type of ['line', 'area']) {
  let original;
  for (const compact of [false, true]) {
    const input = JSON.stringify({ ...chart, type, compact });
    const output = wasm(input);
    assert.ok(native('render', input) === output.svg, 'Native and WebAssembly SVG differ');
    assert.deepEqual(JSON.parse(native('inspect', input)), output.report);
    verify(output, type, compact);
    const { bytes, vertices, omitted, domain } = output.report;
    if (!compact) original = output.report;
    else {
      assert.deepEqual(domain, original.domain);
      assert.ok(omitted > 0 && bytes < original.bytes);
    }
    results.push({ type, compact, vertices, omitted, bytes,
      cliMs: medianMs(() => native('render', input)), wasmMs: medianMs(() => wasm(input)) });
  }
}
console.table(results);
