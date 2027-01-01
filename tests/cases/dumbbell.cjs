'use strict';

const { sizes } = require('./synthetic.cjs');
const pairs = [
  ['direction', [12, 21, 20, 33], [29, 13, 30, 18]],
  ['missing', [4, null, 3, 5, null, 0], [8, 2, null, 0, null, 4]],
  ['disjoint', [null, 8, null, 12], [3, null, 5, null]],
  ['mixed', [-6, 0, 9, -4, 2], [4, -2, -3, -9, 0]],
  ['equal', [6, 6, 6], [6, 6, 6]],
  ['single', [5], [12]],
  ['close', [11.1, 21.3, 31.7], [11.12, 21.31, 31.72]],
  ['negative', [-7, -13, -5], [-2, -4, -12]],
  ['notes', [8, 12, 14, 17], [14, 9, 16, 8]],
  ['gaps', [1, null, 3, null], [2, 1, null, 2]]
];

function* datasets() {
  const themes = ['paper', 'night', 'bold', 'ink', 'nordic'];
  for (const [i, [key, a, b]] of pairs.entries()) {
    const da = i % 2 === 0;
    const spec = {
      type: 'dumbbell', locale: da ? 'da' : 'en', theme: themes[i % themes.length],
      title: da ? 'Ændring i rejsetid' : 'Change in travel time',
      categories: (da ? ['Køge', 'Odense', 'Århus', 'Ribe', 'Rønne', 'Nyborg']
        : ['East', 'West', 'North', 'South', 'Coast', 'Central']).slice(0, a.length),
      series: [{ name: '2025', values: a }, { name: '2026', values: b }],
      highlight: key === 'direction' ? 1 : -1, unit: ' min'
    };
    if (key === 'notes' || key === 'gaps') {
      spec.reference = 10;
      spec.referenceLabel = da ? 'Mål' : 'Target';
      spec.annotations = [
        { series: 0, row: 1, text: da ? 'Før' : 'Before' },
        { series: 1, row: 0, text: da ? 'Efter' : 'After' }
      ];
    }
    yield { id: 'dumbbell-' + key, spec };
  }
}

module.exports = { datasets, sizes };
