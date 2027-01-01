'use strict';

const { sizes } = require('./synthetic.cjs');

// Each point is [row, series, annotation]. Annotate both signs and the
// interior of stacks so the checks distinguish a segment end from a total.
const rows = [
  ['dot', 'single', [[16]], 14, [[0, 0, 'First day']]],
  ['dot', 'compare', [[13, 14, 17], [17, 18, 19]], 15, [[1, 1, 'Second shift']]],
  ['line', 'launch', [[27, 29, 33, 54, 51, 53]], 45, [[3, 0, 'New timetable in effect']]],
  ['line', 'gap', [[4, 8, null, 11], [7, 9, 15, 17]], 10, [[2, 0, 'No reading'], [2, 1, 'New route']]],
  ['line', 'edges', [[10, 15, 17, 19]], 21, [[0, 0, 'Opening'], [3, 0, 'Last day']]],
  ['area', 'trough', [[32, 29, 18, 30, 28]], 22, [[2, 0, 'Storm']]],
  ['bar', 'grouped', [[7, 5, -4, 8], [5, -9, 4, 6]], 3, [[1, 1, 'Repairs'], [2, 0, 'Holiday']]],
  ['horizontal', 'grouped', [[-5, 6, 8, 2], [6, 9, 4, 5]], 4, [[0, 0, 'Rain'], [1, 1, 'Fair']]],
  ['stacked', 'mixed', [[8, -4, 3], [5, -6, -7], [3, 5, -3]], 4, [[0, 1, 'Extra trips'], [1, 1, 'Cancellations']]],
  ['stacked', 'recovery', [[-4, 2, 5], [6, 4, -2], [7, -6, 3]], 0, [[0, 2, 'Service restored']]],
  ['scatter', 'outlier', [[13, 14, 11, 37, 17], [11, 15, 18, 20, 26]], 30, [[3, 0, 'Event'], [4, 1, 'Final day']]],
  ['slope', 'change', [[8, 15], [12, 4]], 10, [[0, 0, 'Trial'], [1, 1, 'End']]],
  ['bar', 'busy', [[11, 9, 13, 15, 17, 12, 8, 14]], 16,
    ['School opens', 'Market day', 'Repair work', 'Library opens', 'Fair', 'Public holiday', 'Festival', 'Rain']
      .map((text, i) => [i, 0, text])]
];

function* datasets() {
  const themes = ['paper', 'night', 'bold', 'ink', 'nordic'];
  for (const [i, [type, name, values, reference, points]] of rows.entries()) {
    const horizontal = type === 'dot' || type === 'horizontal';
    const n = values[0].length;
    const spec = {
      type, locale: 'en', theme: themes[i % themes.length], title: 'Weekly trips',
      xLabel: horizontal ? 'Trips' : 'Week', yLabel: horizontal ? 'Week' : 'Trips',
      unit: '', prefix: '', reference, referenceLabel: 'Target',
      annotations: points.map(([row, series, text]) => ({ row, series, text })),
      categories: Array.from({ length: n }, (_, j) => String(j + 1)),
      series: values.map((v, j) => ({ name: ['Rail', 'Bus', 'Tram'][j], values: v }))
    };
    if (type === 'scatter') spec.xs = [1, 2, 4, 7, 11];
    yield { id: type + '-' + name, spec };
  }
}

module.exports = { datasets, sizes };
