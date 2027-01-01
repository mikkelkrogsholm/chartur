'use strict';

const assert = require('node:assert/strict');
const checkDifference = require('./bench-difference.cjs');
const checkAnnotations = require('./bench-annotations.cjs');

// SVG coordinates have two decimals, and a box edge may sum two independently
// rounded coordinates. Include room for Chromium's float32 conversion.
const epsilon = 0.03;
function near(actual, expected, what, tolerance = epsilon) {
  assert.ok(Math.abs(actual - expected) <= tolerance, what + ': ' + actual + ' vs ' + expected);
}

function scale([low, high], start, end) {
  assert.ok(Number.isFinite(low) && Number.isFinite(high) && low < high, 'Invalid domain');
  return value => {
    const fraction = (value - low) / (high - low);
    assert.ok(fraction >= -1e-8 && fraction <= 1 + 1e-8, 'Outside domain: ' + value);
    return start + fraction * (end - start);
  };
}

function checkAxes(spec, dom, plot, horizontal, ticks, position) {
  const { x, y, width, height } = plot;
  for (const tick of ticks) {
    const target = position(tick);
    const matches = horizontal ? r => [r.x - target, r.y - y, r.w, r.h - height]
      : r => [r.x - x, r.y - target, r.w - width, r.h];
    assert.ok(dom.rules.some(r => matches(r).every(delta => Math.abs(delta) <= epsilon)),
      'Missing or displaced grid line at ' + tick);
  }
  if (spec.type === 'scatter') return;
  const n = spec.categories.length;
  const temporal = ['line', 'area', 'slope', 'difference'].includes(spec.type);
  const seen = new Set();
  assert.ok(dom.categories.length, 'No category labels');
  const shown = new Map();
  for (const label of dom.categories) {
    const i = Number(label.index);
    assert.ok(Number.isInteger(i) && i >= 0 && i < n && !seen.has(i), 'Invalid category index ' + i);
    seen.add(i);
    const text = label.text;
    const [prefix, suffix] = text.split('…');
    const original = spec.categories[i];
    assert.ok(text === original || (suffix !== undefined && original.startsWith(prefix) && original.endsWith(suffix)),
      'Incorrect category name at ' + i);
    assert.ok(!shown.has(text) || shown.get(text) === original, 'Ambiguous category label ' + text);
    shown.set(text, original);
    const fraction = temporal && n > 1 ? i / (n - 1) : (i + 0.5) / n;
    if (horizontal) near(label.y + label.h / 2, y + height * fraction, 'Category y ' + i, 2);
    else {
      const px = x + width * fraction;
      assert.ok(label.x - epsilon <= px && px <= label.x + label.w + epsilon,
        'Category label misses position ' + i);
    }
  }
}

function checkTicks(ticks, spec, position, horizontal, reportValues) {
  assert.ok(ticks.length >= 2, 'Too few visible ticks');
  const units = spec.locale === 'da' ? { 'mia.': 1e9, 'mio.': 1e6, 't.': 1e3 } : { B: 1e9, M: 1e6, k: 1e3 };
  const seen = new Set();
  const rendered = new Set();
  for (const tick of ticks) {
    const value = Number(tick.value);
    assert.ok(tick.value && Number.isFinite(value), 'Invalid tick value');
    let number = tick.text.replace('−', '-').replace(spec.prefix ?? '', '').replace(spec.unit ?? '', '').trim();
    let multiplier = 1;
    for (const [suffix, factor] of Object.entries(units)) {
      if (!number.endsWith(suffix)) continue;
      number = number.slice(0, -suffix.length).trim();
      multiplier = factor;
      break;
    }
    if (spec.locale === 'da') {
      assert.ok(!number.includes('.'), 'Expected Danish decimal comma: ' + tick.text);
      number = number.replace(',', '.');
    }
    assert.ok(number.length, 'Empty tick');
    const tolerance = Math.max(Number.MIN_VALUE, Math.abs(value) * 2 * Number.EPSILON);
    near(Number(number) * multiplier, value, 'Tick ' + tick.text, tolerance);
    assert.ok(!seen.has(value), 'Duplicate tick ' + tick.text);
    seen.add(value);
    assert.ok(!rendered.has(tick.text), 'Indistinguishable visible ticks: ' + tick.text);
    rendered.add(tick.text);
    if (reportValues) assert.ok(reportValues.some(x => Math.abs(x - value) <= tolerance), 'Tick absent in report');
    if (horizontal) near(tick.anchorX, position(value), 'Tick x');
    else near(tick.y + tick.h / 2, position(value), 'Tick y center', 2);
  }
}

// Compare every command, including disjoint subpaths. A continuous path
// across a null would have L rather than M at the start of the next run.
function commandsOf(paths) {
  const tokens = [];
  for (const { d, matrix } of paths) {
    const [a, b, c, e, tx, ty] = matrix;
    const commands = d.match(/[MLZ]|-?(?:\d*\.)?\d+(?:e[+-]?\d+)?/gi) || [];
    assert.equal(commands.join(''), d.replace(/[\s,]/g, ''), 'Unexpected path syntax');
    for (let i = 0; i < commands.length;) {
      const cmd = commands[i++];
      if (cmd === 'Z') { tokens.push([cmd]); continue; }
      const x = Number(commands[i++]), y = Number(commands[i++]);
      tokens.push([cmd, a * x + c * y + tx, b * x + e * y + ty]);
    }
  }
  return tokens;
}

function checkPath(paths, expected, what) {
  const tokens = commandsOf(paths);
  assert.equal(tokens.length, expected.length, what + ' command count');
  expected.forEach(([cmd, x, y], i) => {
    const location = what + ' command ' + i;
    assert.equal(tokens[i][0], cmd, location);
    if (cmd === 'Z') return;
    near(tokens[i][1], x, location + ' x');
    near(tokens[i][2], y, location + ' y');
  });
}

function checkCurves(spec, dom, plot, y) {
  const x = i => plot.x + plot.width * (spec.categories.length === 1 ? 0.5 : i / (spec.categories.length - 1));
  if (spec.type === 'difference') checkDifference(spec, dom, x, y, commandsOf, epsilon);
  for (const point of dom.circles) {
    const value = spec.series[point.series]?.values[point.row];
    assert.ok(Number.isFinite(value), 'Extra point or marker on missing observation');
    near(point.x + point.w / 2, x(Number(point.row)), 'Marker x');
    near(point.y + point.h / 2, y(value), 'Marker y');
  }
  spec.series.forEach(({ values }, j) => {
    const line = [], area = [];
    for (let i = 0; i < values.length; i++) {
      if (values[i] === null) continue;
      const start = values[i - 1] == null, end = values[i + 1] == null;
      const point = [x(i), y(values[i])];
      line.push([start ? 'M' : 'L', ...point]);
      if (start && end) {
        assert.ok(dom.circles.some(c => c.series === String(j) && c.w > 0 && c.h > 0 &&
          Math.abs(c.x + c.w / 2 - point[0]) < epsilon && Math.abs(c.y + c.h / 2 - point[1]) < epsilon),
          'No visible marker at isolated observation ' + j + '/' + i);
      }
      if (spec.type !== 'area') continue;
      if (start) area.push(['M', x(i), y(0)]);
      area.push(['L', ...point]);
      if (end) area.push(['L', x(i), y(0)], ['Z']);
    }
    checkPath(dom.paths.filter(p => p.line === String(j)), line, 'Line ' + j);
    checkPath(dom.paths.filter(p => p.area === String(j)), area, 'Area ' + j);
  });
}

function checkLinks(spec, dom, plot, position) {
  const links = new Map(dom.links.map(link => [link.index, link]));
  assert.equal(links.size, dom.links.length, 'Duplicate connector');
  for (const [i, a] of spec.series[0].values.entries()) {
    const b = spec.series[1].values[i], link = links.get(String(i));
    if (a === null || b === null) {
      assert.ok(!link, 'Unexpected connector at missing value ' + i);
      continue;
    }
    assert.ok(link, 'Missing connector ' + i);
    const y = plot.y + (i + 0.5) * plot.height / spec.categories.length;
    near(link.x1, position(a), 'Connector origin ' + i);
    near(link.x2, position(b), 'Connector end ' + i);
    near(link.y1, y, 'Connector row ' + i);
    near(link.y2, y, 'Connector row ' + i);
    near(link.h, 0, 'Non-horizontal connector ' + i);
    near(link.w, Math.abs(position(a) - position(b)), 'Connector width ' + i);
    links.delete(String(i));
  }
  assert.equal(links.size, 0, 'Unexpected connector');
}

function checkMarks(spec, dom, plot, position, scatterX, horizontal) {
  if (spec.type === 'dumbbell') checkLinks(spec, dom, plot, position);
  const dots = ['scatter', 'dot', 'dumbbell'].includes(spec.type);
  const elements = dots ? dom.circles : dom.bars;
  const marks = new Map(elements.map(m => [m.series + '/' + m.row, m]));
  assert.equal(marks.size, elements.length, 'Duplicate mark');
  const band = (horizontal ? plot.height : plot.width) / spec.categories.length;
  // For grouped bars, test equal spacing and symmetry about the band
  // center without assuming a specific bar-width or padding policy.
  const steps = [];
  spec.categories.forEach((_, i) => {
    let positive = 0, negative = 0;
    const start = (horizontal ? plot.y : plot.x) + band * i;
    let previousEnd = start;
    spec.series.forEach(({ values }, j) => {
      const key = j + '/' + i, value = values[i];
      if (value === null) {
        assert.ok(!marks.has(key), 'Mark for null at ' + key);
        return;
      }
      const mark = marks.get(key);
      assert.ok(mark, 'Missing mark at ' + key);
      marks.delete(key);
      const { x, y, w, h } = mark;
      if (dots) {
        assert.ok(w > 0 && h > 0, 'Invisible dot ' + key);
        near(x + w / 2, scatterX ? scatterX(spec.xs[i]) : position(value), 'Dot x ' + key);
        near(y + h / 2, scatterX ? position(value) : start + band / 2, 'Dot y ' + key);
        return;
      }
      let base = 0;
      const offset = horizontal ? y : x, thickness = horizontal ? h : w;
      assert.ok(thickness > 0 && offset >= start - epsilon && offset + thickness <= start + band + epsilon,
        'Outside category band at ' + key);
      if (spec.type === 'stacked') {
        near(offset + thickness / 2, start + band / 2, 'Stack center ' + key);
        base = value < 0 ? negative : positive;
        if (value < 0) negative += value;
        else positive += value;
      } else {
        assert.ok(offset >= previousEnd - epsilon, 'Grouped bars overlap at ' + key);
        previousEnd = offset + thickness;
        const slot = j - (spec.series.length - 1) / 2;
        const shift = offset + thickness / 2 - (start + band / 2);
        if (slot === 0) near(shift, 0, 'Center bar ' + key);
        else steps.push({ slot, shift, key });
      }
      const a = position(base), b = position(base + value);
      near(horizontal ? x : y, Math.min(a, b), 'Bar origin ' + key);
      near(horizontal ? w : h, Math.abs(a - b), 'Bar extent ' + key);
    });
  });
  assert.equal(marks.size, 0, 'Unexpected additional marks');
  if (steps.length) {
    const stride = steps.reduce((sum, { slot, shift }) => sum + slot * shift, 0) /
      steps.reduce((sum, { slot }) => sum + slot * slot, 0);
    assert.ok(stride > 0, 'Inverted bar order');
    for (const { slot, shift, key } of steps) near(shift, slot * stride, 'Group spacing ' + key);
  }
}

module.exports = function check(spec, svg, report, dom) {
  const { type, width, height, categories, series } = spec;
  const rows = categories.length;
  const missing = series.reduce((n, s) => n + s.values.filter(v => v === null).length, 0);
  const expected = {
    type, width, height, rows, series: series.length, missing,
    marks: rows * series.length - missing, bytes: Buffer.byteLength(svg)
  };
  for (const [field, value] of Object.entries(expected)) assert.equal(report[field], value, 'Report ' + field);
  assert.ok(Array.isArray(report.warnings), 'Missing warnings array');
  assert.equal(dom.lang, spec.locale ?? 'en', 'SVG language');
  for (const { name } of series) assert.ok(dom.desc?.includes(name), 'Series missing from description: ' + name);
  assert.equal(dom.title, spec.title, 'XML title round-trip');
  assert.equal(dom.width, width);
  assert.equal(dom.height, height);
  assert.deepEqual(dom.viewBox.trim().split(/[ ,]+/).map(Number), [0, 0, width, height]);
  assert.deepEqual(dom.groups.slice().sort(), series.map((_, j) => String(j)));
  if (series.length > 1) {
    assert.equal(dom.seriesLabels.length, series.length, 'Unidentified series');
    assert.equal(new Set(dom.seriesLabels).size, series.length, 'Indistinguishable series labels');
  }

  const { plot, domain, xDomain, ticks } = report;
  const { x, y, width: w, height: h } = plot;
  assert.ok(w > 0 && h > 0 && x >= 0 && y >= 0 && x + w <= width && y + h <= height, 'Invalid plot');
  const horizontal = ['horizontal', 'dot', 'dumbbell'].includes(type);
  const position = horizontal ? scale(domain, x, x + w) : scale(domain, y + h, y);
  if (spec.zero || ['bar', 'horizontal', 'stacked', 'area'].includes(type)) position(0);
  else {
    // An auto-scaled chart with numerically distinct points should retain
    // visible variation even when the data has a large common offset.
    const values = series.flatMap(s => s.values).filter(Number.isFinite);
    const low = Math.min(...values), high = Math.max(...values);
    if (high > low) assert.ok(Math.abs(position(high) - position(low)) >= 1, 'Auto-scale collapses distinct values');
  }
  assert.ok(Array.isArray(ticks) && ticks.length >= 2 && ticks.every((v, i) =>
    Number.isFinite(v) && (!i || v > ticks[i - 1])), 'Invalid reported ticks');
  checkTicks(dom.ticks, spec, position, horizontal, ticks);
  const scatterX = type === 'scatter' ? scale(xDomain, x, x + w) : null;
  if (scatterX) {
    checkTicks(dom.xTicks, spec, scatterX, true);
    const low = Math.min(...spec.xs), high = Math.max(...spec.xs);
    if (high > low) assert.ok(scatterX(high) - scatterX(low) >= 1, 'Auto-scale collapses distinct x values');
  }
  if (['line', 'area', 'slope', 'difference'].includes(type)) checkCurves(spec, dom, plot, position);
  else checkMarks(spec, dom, plot, position, scatterX, horizontal);
  checkAxes(spec, dom, plot, horizontal, ticks, position);
  for (const unit of [spec.unit, spec.prefix].filter(Boolean)) {
    assert.ok(dom.ticks.every(t => t.text.includes(unit)) ||
      dom.labels.some(t => t.role === 'unit' && t.text.includes(unit.trim())), 'Missing visible unit ' + unit);
  }
  checkAnnotations(spec, dom, report, position, horizontal, near);
};
