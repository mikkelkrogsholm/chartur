'use strict';
// Run after build.sh. Exercise the shipped JS module as well as native Blood.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const { chromium } = require('playwright-core');
const inspect = require('./bench-browser.cjs');

const date = 'examples/grammar/calendar';
const options = require('../' + date + '.json');
const csv = fs.readFileSync(date + '.csv', 'utf8');
const dayNumber = text => Date.parse(text + 'T00:00:00Z') / 86400000;

function cli(command, spec, ok = true) {
  const args = spec ? [command, '-'] : [command, date + '.csv', '--spec', date + '.json'];
  const run = spawnSync('build/chartur', args, { encoding: 'utf8', input: JSON.stringify(spec) });
  assert.equal(run.status, ok ? 0 : 1, run.stderr);
  return ok ? run.stdout : JSON.parse(run.stderr).error;
}

async function run() {
  const { render, fit, html } = await import('../build/chartur.mjs');
  const sample = render(options, csv);
  const { data, ...report } = sample.report;
  assert.equal(data.dateX, true);
  assert.equal(data.xs, undefined);
  assert.equal(data.categories[0], '2023-12-29');
  const { x, ...settings } = options;
  const chart = { ...settings, ...data };
  assert.deepEqual(render(chart), { svg: sample.svg, report });
  assert.deepEqual(JSON.parse(cli('inspect')), report);
  assert.equal(cli('render'), sample.svg);
  assert.deepEqual(JSON.parse(cli('fit')), fit(options, csv));
  assert.equal(cli('html'), html(options, csv));
  assert.ok(html(chart).includes('<th scope="row">2024-01-03</th>'));
  for (const bad of ['2023-02-29', '1900-02-29', '2020-05-01Z', '2020-1-01', ' 2001-01-01']) {
    const input = { ...chart, categories: [bad, ...chart.categories.slice(1)] };
    const error = cli('render', input, false);
    assert.match(error, /dateX at row 1, byte/);
    assert.throws(() => render(input), { message: error });
  }

  const browser = await chromium.launch();
  let count = 0;
  try {
    const page = await browser.newPage();
    for (const dates of [
      chart.categories,
      ['2024-03-01','2024-02-28','2024-02-29','2024-02-29','2024-03-02'],
      Array(5).fill('1969-12-31'),
      ['0000-01-01','0100-01-01','1900-03-01','2024-01-02','9999-12-31'],
      ['2023-01-28','2023-03-02','2023-11-30','2024-01-01','2024-11-27']
    ]) {
      for (const width of [320, 680, 1200]) {
        for (const split of [false, true]) {
          const input = { ...chart, categories: dates, width, height: 620,
            ...(split ? { facet: ['East','West','East','West','East'], columns: 2, locale: 'da' } : {}) };
          const { svg, report: result } = render(input);
          assert.equal(cli('render', input), svg);
          assert.deepEqual(JSON.parse(cli('inspect', input)), result);
          const dom = await page.evaluate(inspect, svg);
          assert.deepEqual(dom.errors, []);
          const [lo, hi] = result.xDomain;
          const days = dates.map(dayNumber);
          const single = Math.min(...days) === Math.max(...days);
          assert.equal(lo, Math.min(...days) - (single ? 0.5 : 0));
          assert.equal(hi, Math.max(...days) + (single ? 0.5 : 0));
          assert.equal(result.coverage.omittedNumericTicks, 0);
          const panels = await page.evaluate(() => [...document.querySelectorAll('g[data-panel]')].map(g => ({
            xs: [...g.querySelectorAll('circle[data-row]')].map(p => +p.getAttribute('cx')),
            ticks: [...g.querySelectorAll('[data-date]')].map(t => [t.textContent,t.dataset.date,+t.dataset.xtick,+t.getAttribute('x')])
          })));
          assert.equal(panels.length, split ? 2 : 1);
          for (const [k,panel] of panels.entries()) {
            const { x, width: w } = result.panels[k].plot;
            const project = day => x + (day - lo) * w / (hi - lo);
            const rows = days.filter((_, i) => !split || i % 2 === k);
            assert.equal(panel.xs.length, rows.length);
            // Axis dimensions and SVG anchors round independently to 0.01 px.
            panel.xs.forEach((v,i) => assert.ok(Math.abs(v-project(rows[i])) < 0.02));
            assert.deepEqual(panel.ticks.map(t => t[0]), result.dateTicks);
            assert.equal(panel.ticks.length === 1, single);
            for (const [label, iso, day, anchor] of panel.ticks) {
              assert.equal(label, iso);
              assert.equal(day, dayNumber(iso));
              assert.ok(Math.abs(anchor - project(day)) < 0.02);
            }
          }
          count++;
        }
      }
    }
  } finally { await browser.close(); }
  console.log(count, 'calendar layouts passed, including facets, leap days, singleton dates and unordered rows.');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
