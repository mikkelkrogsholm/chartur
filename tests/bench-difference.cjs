'use strict';

const assert = require('node:assert/strict');

// Integrate gaps between data lines analytically and compare to polygon
// areas computed with the shoelace formula. Vertical slices check position.
module.exports = function checkDifference(spec, dom, x, y, commandsOf, epsilon) {
  const regions = dom.paths.filter(p => p.lead !== undefined).map(path => {
    assert.ok(['0', '1'].includes(path.lead), 'Invalid leader');
    const commands = commandsOf([path]);
    assert.match(commands.map(c => c[0]).join(''), /^ML{2,}Z$/, 'Expected a closed polygon');
    const points = commands.slice(0, -1).map(([, u, v]) => [u, v]);
    return { lead: Number(path.lead), points };
  });
  const expected = [0, 0], actual = [0, 0], perimeter = [0, 0];
  const vertices = [];
  const [a, b] = spec.series.map(s => s.values);
  const mix = (u, v, t) => u + (v - u) * t;
  const near = (p, q) => Math.abs(p[0] - q[0]) <= epsilon && Math.abs(p[1] - q[1]) <= epsilon;
  for (let i = 1; i < a.length; i++) {
    const j = i - 1;
    if ([a[j], a[i], b[j], b[i]].includes(null)) continue;
    const d0 = a[j] - b[j], d1 = a[i] - b[i];
    if (d0 === 0 && d1 === 0) continue;
    const cuts = [0, 1];
    if (d0 * d1 < 0) {
      const t = Math.abs(d0) / (Math.abs(d0) + Math.abs(d1));
      cuts.splice(1, 0, t);
      const crossing = [mix(x(j), x(i), t), mix(y(a[j]), y(a[i]), t)];
      for (const id of [0, 1]) {
        assert.ok(regions.some(r => r.lead === id && r.points.some(p => near(p, crossing))),
          'Missing crossing vertex in region ' + id + ' at step ' + i);
      }
    }
    const first = t => mix(y(a[j]), y(a[i]), t);
    const second = t => mix(y(b[j]), y(b[i]), t);
    const gap = t => Math.abs(first(t) - second(t));
    const dx = x(i) - x(j);
    for (const t of cuts) {
      const u = x(j) + t * dx;
      vertices.push([u, first(t)], [u, second(t)]);
    }
    for (let k = 1; k < cuts.length; k++) {
      const left = cuts[k - 1], right = cuts[k], t = (left + right) / 2;
      const lead = mix(d0, d1, t) > 0 ? 0 : 1;
      expected[lead] += dx * (right - left) * (gap(left) + gap(right)) / 2;
      const slice = x(j) + t * dx;
      const hits = [];
      for (const region of regions) {
        for (const [m, [u, v]] of region.points.entries()) {
          const [u0, v0] = region.points.at(m - 1);
          if ((u < slice) === (u0 < slice)) continue;
          assert.equal(region.lead, lead, 'Wrong leader at step ' + i);
          hits.push(mix(v0, v, (slice - u0) / (u - u0)));
        }
      }
      assert.equal(hits.length, 2, 'Expected one filled interval at step ' + i);
      hits.sort((p, q) => p - q);
      const tolerance = epsilon * (1 + Math.max(Math.abs(first(1) - first(0)), Math.abs(second(1) - second(0))) / dx);
      assert.ok(Math.abs(hits[0] - Math.min(first(t), second(t))) <= tolerance, 'Misplaced upper boundary');
      assert.ok(Math.abs(hits[1] - Math.max(first(t), second(t))) <= tolerance, 'Misplaced lower boundary');
    }
  }
  for (const { lead, points } of regions) {
    let twiceArea = 0;
    for (const [i, p] of points.entries()) {
      assert.ok(vertices.some(q => near(p, q)), 'Unexpected polygon vertex ' + p);
      const q = points.at(i - 1);
      twiceArea += p[0] * q[1] - p[1] * q[0];
      perimeter[lead] += Math.hypot(p[0] - q[0], p[1] - q[1]);
    }
    assert.ok(Math.abs(twiceArea) > 0, 'Empty polygon');
    actual[lead] += Math.abs(twiceArea) / 2;
  }
  for (const lead of [0, 1]) {
    assert.ok(Math.abs(expected[lead] - actual[lead]) <= epsilon * perimeter[lead],
      'Difference area for series ' + lead + ': ' + actual[lead] + ' vs ' + expected[lead]);
  }
};
