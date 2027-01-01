'use strict';

const assert = require('node:assert/strict');

// Project line coordinates from data and read bar ends / dot centers from
// the SVG. The geometry suite has already verified the underlying marks.
function target(spec, dom, plot, position, horizontal, { row, series }) {
  const match = mark => Number(mark.row) === row && Number(mark.series) === series;
  const value = spec.series[series].values[row];
  if (['line', 'area', 'slope', 'difference'].includes(spec.type)) {
    const n = spec.categories.length;
    return [plot.x + plot.width * (n === 1 ? 0.5 : row / (n - 1)), position(value)];
  }
  if (['scatter', 'dot', 'dumbbell'].includes(spec.type)) {
    const { x, y, w, h } = dom.circles.find(match);
    return [x + w / 2, y + h / 2];
  }
  const { x, y, w, h } = dom.bars.find(match);
  if (horizontal) return [value < 0 ? x : x + w, y + h / 2];
  return [x + w / 2, value < 0 ? y + h : y];
}

// Clip a line segment to a rectangle. A nonempty interval means that the
// opaque label background would cover the line's center.
function crosses(box, x1, y1, x2, y2) {
  let begin = 0, end = 1;
  for (const [a, b, low, high] of [[x1, x2, box.x, box.x + box.w], [y1, y2, box.y, box.y + box.h]]) {
    if (a === b) {
      if (a < low || a > high) return false;
      continue;
    }
    const t0 = (low - a) / (b - a), t1 = (high - a) / (b - a);
    begin = Math.max(begin, Math.min(t0, t1));
    end = Math.min(end, Math.max(t0, t1));
  }
  return begin <= end;
}

function checkOcclusion(spec, dom, plot, position) {
  for (const box of dom.callouts) {
    const message = 'Callout ' + box.index + ' obscures ';
    for (const bar of dom.bars) {
      const w = Math.min(bar.x + bar.w, box.x + box.w) - Math.max(bar.x, box.x);
      const h = Math.min(bar.y + bar.h, box.y + box.h) - Math.max(bar.y, box.y);
      assert.ok(w <= 0 || h <= 0, message + 'bar ' + bar.series + '/' + bar.row);
    }
    for (const point of [...dom.circles, ...dom.pins]) {
      const x = point.x + point.w / 2, y = point.y + point.h / 2;
      const dx = Math.max(box.x - x, 0, x - box.x - box.w);
      const dy = Math.max(box.y - y, 0, y - box.y - box.h);
      assert.ok(Math.hypot(dx, dy) >= point.w / 2, message + 'a dot or pin');
    }
    for (const link of dom.links) {
      assert.ok(!crosses(box, link.x1, link.y1, link.x2, link.y2), message + 'connector ' + link.index);
    }
    if (!['line', 'area', 'slope', 'difference'].includes(spec.type)) continue;
    for (const { values } of spec.series) {
      const x = i => plot.x + plot.width * i / (values.length - 1);
      for (let i = 1; i < values.length; i++) {
        if (values[i - 1] === null || values[i] === null) continue;
        assert.ok(!crosses(box, x(i - 1), position(values[i - 1]), x(i), position(values[i])), message + 'line');
      }
    }
  }
}

module.exports = function checkAnnotations(spec, dom, report, position, horizontal, near) {
  const { plot, warnings } = report;
  const text = role => dom.labels.filter(label => label.role === role).map(label => label.text).join(' ');
  assert.equal(text('x-label'), spec.xLabel ?? '');
  assert.equal(text('y-label'), spec.yLabel ?? '');
  if (spec.reference === undefined) assert.equal(dom.references.length, 0, 'Unexpected reference line');
  else {
    assert.equal(dom.references.length, 1, 'Expected one reference line');
    const ref = dom.references[0];
    assert.equal(ref.value, spec.reference);
    const at = position(spec.reference);
    near(ref.x, horizontal ? at : plot.x, 'Reference x');
    near(ref.y, horizontal ? plot.y : at, 'Reference y');
    near(ref.w, horizontal ? 0 : plot.width, 'Reference width');
    near(ref.h, horizontal ? plot.height : 0, 'Reference height');
    assert.ok(dom.desc.includes(spec.referenceLabel), 'Missing accessible reference');
    if (text('reference')) assert.equal(text('reference'), spec.referenceLabel);
    else assert.ok(warnings.some(w => /reference.*label.*fit/i.test(w)), 'No warning for omitted reference label');
  }

  let placed = 0;
  for (const [i, requested] of (spec.annotations ?? []).entries()) {
    const note = { series: 0, ...requested };
    const pin = dom.pins.filter(p => p.index === String(i));
    const label = dom.labels.filter(l => l.annotation === String(i)).map(l => l.text).join(' ');
    const missing = spec.series[note.series].values[note.row] === null;
    const warning = warnings.find(w => w.startsWith('Annotation ' + i + ' '));
    assert.equal(dom.desc.includes(note.text), !missing, 'Accessible annotation must have a valid target ' + i);
    if (!label || missing) {
      assert.equal(label, '', 'Annotation on missing observation ' + i);
      assert.equal(pin.length, 0, 'Orphan pin ' + i);
      assert.match(warning || '', missing ? /missing/i : /omitted/i, 'Missing warning for annotation ' + i);
      continue;
    }
    assert.equal(warning, undefined, 'Placed annotation marked as missing ' + i);
    assert.equal(label, note.text, 'Annotation text ' + i);
    assert.equal(pin.length, 1, 'Expected one pin for annotation ' + i);
    const [x, y] = target(spec, dom, plot, position, horizontal, note);
    assert.ok(pin[0].w > 0 && pin[0].h > 0, 'Invisible pin ' + i);
    near(pin[0].x + pin[0].w / 2, x, 'Pin x ' + i);
    near(pin[0].y + pin[0].h / 2, y, 'Pin y ' + i);
    const { x1, y1, x2, y2 } = pin[0].leader;
    near(x1, x, 'Leader x ' + i);
    near(y1, y, 'Leader y ' + i);
    const box = dom.callouts.find(c => c.index === String(i));
    assert.ok(box, 'Missing label background ' + i);
    near(x2, Math.max(box.x, Math.min(box.x + box.w, x)), 'Leader attachment x ' + i);
    near(y2, Math.max(box.y, Math.min(box.y + box.h, y)), 'Leader attachment y ' + i);
    for (const t of dom.labels) {
      const bounds = { x: t.x, y: t.y, w: t.right - t.x, h: t.bottom - t.y };
      assert.ok(!crosses(bounds, x1, y1, x2, y2), 'Leader ' + i + ' crosses ' + t.text);
    }
    placed++;
  }
  assert.equal(dom.callouts.length, placed + Number(Boolean(text('reference'))), 'Missing callout backgrounds');
  checkOcclusion(spec, dom, plot, position);
  assert.equal(placed, dom.pins.length, 'Unexpected pin');
  assert.equal(placed, report.annotationsPlaced, 'Report annotationsPlaced');
};
