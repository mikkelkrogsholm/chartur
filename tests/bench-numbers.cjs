'use strict';

// Sweep relative gaps independently of the labelled SVG corpus. Combining
// the two smallest gaps with large offsets exercises IEEE-754 rounding.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createEngine } = require('../engine.cjs');
const engine = createEngine(fs.readFileSync(path.resolve(__dirname, '../build/chartur.wasm')));
const exponents = [-25, -15, -9, -6, -2, 0, 1, 2, 3, 7, 9, 10, 11, 12];
const fractions = [0.1, 0.5, 0.91, 1];
const gaps = [0.3, 0.001, 5e-5, 1e-8, 5e-10, 1e-13, 1e-14, 1e-15, 2e-16];

function check(a, b) {
  const { svg, report } = engine({
    type: 'line', width: 720, height: 480,
    categories: ['A', 'B'], series: [{ name: 'Series', values: [a, b] }]
  });
  const [min, max] = report.domain;
  assert.ok(min < max && Number.isFinite(max - min), 'Invalid domain');
  const scale = report.plot.height / (max - min);
  assert.ok((min - a) * scale <= 0.03 && (b - max) * scale <= 0.03, 'Clipped endpoint');
  assert.ok((b - a) * scale >= 1, 'Variation below one pixel');
  const ticks = report.ticks;
  assert.ok(ticks.length >= 2 && ticks.every((v, i) => Number.isFinite(v) && (!i || v > ticks[i - 1])),
    'Expected increasing ticks');
  const labels = [...svg.matchAll(/<text [^>]+data-tick="[^"]+"[^>]*>([^<]+)<\/text>/g)].map(m => m[1]);
  assert.equal(labels.length, ticks.length, 'Lost vertical tick');
  assert.equal(new Set(labels).size, labels.length, 'Duplicate labels ' + labels);
  assert.doesNotMatch(svg, /NaN|Infinity|undefined/);
}

let cases = 0, failures = 0;
for (const exponent of exponents) {
  for (const fraction of fractions) {
    for (const gap of gaps) {
      const high = 10 ** exponent * fraction;
      const low = high * (1 - gap);
      cases++;
      try {
        check(low, high);
      } catch (error) {
        console.error([low, high], error.message);
        failures++;
      }
    }
  }
}
console.log({ cases, failures });
if (failures) process.exitCode = 1;
