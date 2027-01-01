'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
function run(args, input) {
  return execFileSync(path.join(root, 'build/chartur'), args, { cwd: root, encoding: 'utf8', input });
}

const csv = ['examples/temperatur.csv', '--locale', 'da', '--unit', ' °C'];
const report = JSON.parse(run(['inspect', ...csv]));
assert.deepEqual([report.rows, report.series, report.marks, report.missing], [7, 2, 13, 1]);
const options = [...csv, '--title', 'Temperatur ved kysten og i indlandet', '--source', 'Eksempeldata'];
const temperatures = run(['render', ...options]);
assert.equal(temperatures.match(/data-line="1" d="([^"]+)"/)[1].match(/M/g).length, 2);
const html = run(['html', ...options]);
assert.equal(html.match(/<svg /g).length, 3);
assert.ok(html.includes('<summary>Vis data</summary>'));
assert.ok(html.includes('<th scope="row">April</th><td>7,5 °C</td><td>Mangler</td>'));
assert.ok(html.includes('<td>-3,4 °C</td>'));

const routes = require('../examples/routes.json');
const { recommended, fullCoverage } = JSON.parse(run(['fit', 'examples/routes.json']));
assert.equal(fullCoverage, true);
assert.deepEqual(recommended, { width: routes.width, height: routes.height });
const original = JSON.parse(run(['inspect', 'examples/routes.json']));
assert.equal(original.coverage.omittedNumericTicks, 0);
assert.ok(original.plot.width >= routes.width * 0.45);
const resized = JSON.stringify({ ...routes, ...recommended });
assert.equal(JSON.parse(run(['inspect', '-'], resized)).coverage.fullCategories, routes.categories.length);
const svg = run(['render', '-'], resized);
assert.ok(routes.categories.every(name => svg.includes(name)));

assert.equal(JSON.parse(run(['inspect', 'examples/power.json'])).annotationsPlaced, 1);
assert.ok(run(['render', 'examples/power.json']).includes('2 kW surplus'));
console.log('CLI cookbook checks passed.');
