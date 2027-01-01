'use strict';

// These edge cases have their own results file and never alter the main
// benchmark's input distribution, timings or success rate.
const cases = {
  compact: { values: [-4, 17, -8, 11], count: 8, note: 'Foreløbige tal' },
  crowded: {
    values: [27, 24, 17, 16], count: 8, note: 'Foreløbige tal',
    title: 'Når mange forskellige målinger skal vises i det samme diagram på en lille skærm',
    subtitle: 'Andelen af indbyggere i husstande med to eller flere indkomster'
  },
  unicode: {
    title: 'Årgang – færre end 5 % 🎯 漢字', values: [0.5, 0.01, 0, 0.42], count: 2,
    categories: ['Århus', 'København Ø', '東京', 'Zürich ⚡']
  },
  spaces: {
    title: 'Korte   og   lange                                              mellemrum',
    values: [1, 2, 3, 4], subtitle: 'Tekst med mange  mellemrum og tegn < & >'
  },
  thin: { values: [-0.001, -1.7e-6, -0.5, -12], count: 2 },
  mixed: { values: [-0.004, 999999999999, -999999999999, 0.03] },
  offset: { values: [987654321.0001, 987654321.0002, 987654321.0003, 987654321.0004] },
  tiny: { values: [1.5e-14, -2.1e-14, 3.4e-14, -8.67e-14] },
  close: { values: [999999999999.998, 999999999999.999, 1000000000000, 999999999999.997] },
  negative: { values: [-6e-8, -9e-8, -12e-8, -7e-8] },
  fraction: { values: [0.1, 0.2, 0.3, 0.4], count: 3 },
  flat: { values: [1e-7, 1e-7, 1e-7, 1e-7] },
  unit: {
    title: 'Årlige ændringer i husstandens udledning af drivhusgasser fra transport',
    unit: ' kilogram CO₂-ækvivalenter pr. indbygger', values: [27, 24, 17, 16], count: 8
  },
  legend: { values: [1.4, 1.7, 1.5, 1.6], count: 8 },
  single: { values: [7] },
  shifted: { values: [28, 29, 27, 30], xs: [1000000.00001, 1000000.00002, 1000000.00004, 1000000.00006] }
};

function* datasets() {
  const themes = ['paper', 'ink', 'night', 'nordic', 'bold'];
  for (const [j, type] of ['line', 'area', 'bar', 'horizontal', 'stacked', 'scatter', 'dot', 'slope'].entries()) {
    for (const [i, [key, c]] of Object.entries(cases).entries()) {
      const n = type === 'slope' ? 2 : c.values.length;
      const categories = (c.categories || ['A', 'B', 'C', 'D']).slice(0, n);
      const series = Array.from({ length: c.count || 1 }, (_, index) => ({
        name: (key === 'legend' ? 'Fremskrivning for boligområde ' : 'S') + (index + 1),
        values: key === 'single' && type === 'slope' ? [7, null] : c.values.slice(0, n).map(v => v * (index + 1))
      }));
      const spec = {
        type, title: c.title || 'Målinger', subtitle: c.subtitle || 'Udvalgte distrikter',
        source: 'Testdata', note: c.note || '', theme: themes[(i + j) % themes.length],
        unit: c.unit || '', prefix: '', locale: 'da', categories, series
      };
      if (type === 'scatter') spec.xs = c.xs || [-2.5, -1.4, 0.02, 4.1].slice(0, n);
      yield { id: [type, key].join('-'), spec };
    }
  }
}

module.exports = { datasets, sizes: [[320, 320]] };
