'use strict';

const { sizes } = require('./synthetic.cjs');
const pairs = [
  ['cross', [14, 7], [2, 10]],
  ['reverse', [2, 10], [14, 7]],
  ['positive', [19, 22, 16, 25], [13, 6, 9, 21]],
  ['negative', [-8, -9, -11, -7], [-6, -2, -7, -5]],
  ['mixed', [-4, 8, 3, -7], [2, 0, -4, 6]],
  ['touch', [5, 6, 7], [2, 6, 4]],
  ['ties', [5, 4, 5, 7, 6], [5, 1, 5, 9, 6]],
  ['plateau', [8, 3, 5, 3, 1], [4, 3, 5, 3, 4]],
  ['equal', [1, 5, 4, 8], [1, 5, 4, 8]],
  ['gaps', [1, 3, null, 2, 6, 5, 9, 8], [4, 2, 1, 8, 7, null, 3, 4]],
  ['isolated', [5, null, 3, null, 9], [null, 8, 9, 1, 3]],
  ['alternating', [9, 3, 7, 1, 9, 2, 8, 2], [6, 7, 1, 4, 1, 5, 1, 8]],
  ['decimal', [3.25, 3.28, 3.18, 3.3], [3.275, 3.277, 3.25, 3.1]],
  ['origin', [0, -5, 2, -6], [0, 0, 0, 0]],
  ['both-negative', [-2, -9, -1, -8], [-7, -5, -6, -3]]
];

function* datasets() {
  const themes = ['paper', 'ink', 'nordic', 'night', 'bold'];
  for (const [i, [key, a, b]] of pairs.entries()) {
    const da = i % 2 === 0;
    const spec = {
      type: 'difference', locale: da ? 'da' : 'en', theme: themes[i % themes.length],
      title: da ? 'Temperaturer i marts' : 'March temperatures', unit: '°C',
      categories: a.map((_, j) => String(j + 1)),
      series: [{ name: da ? 'By' : 'City', values: a }, { name: da ? 'Kyst' : 'Coast', values: b }]
    };
    if (key === 'alternating') spec.annotations = [{ row: 3, series: 0, text: 'Low' }];
    yield { id: 'difference-' + key, spec };
  }
}

module.exports = { datasets, sizes };
