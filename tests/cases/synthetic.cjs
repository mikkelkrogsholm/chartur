'use strict';

const sizes = [[360, 420], [720, 480], [1200, 660]];
const kinds = ['line', 'area', 'bar', 'horizontal', 'stacked', 'scatter', 'dot', 'slope'];
const themes = ['paper', 'ink', 'night', 'nordic', 'bold'];
const regions = {
  en: ['North', 'South', 'West', 'East', 'Islands', 'Central', 'Capital', 'Coast'],
  da: ['Nord', 'Syd', 'Vest', 'Øst', 'Øerne', 'Midt', 'Hovedstad', 'Kyst']
};
const locations = {
  en: ['York', 'Leeds', 'London', 'Oxford', 'Bristol', 'Hull', 'Bath', 'Carlisle', 'Derby', 'Lincoln', 'Liverpool', 'Dover'],
  da: ['Køge', 'Århus', 'Næstved', 'Odense', 'Ribe', 'Aalborg', 'Skagen', 'Nyborg', 'Horsens', 'Esbjerg', 'Rønne', 'Sønderborg']
};

// Each row is a family of datasets. Use integer arithmetic before scaling
// so a failing input can be replicated across platforms without a PRNG.
const recipes = [
  // id, rows, series, English, Danish, value(row, series, seed)
  ['growth', 7, 1, 'New members', 'Nye medlemmer', (i, j, s) => 11 + i * s],
  ['debt', 5, 2, 'Budget deficits', 'Underskud', (i, j, s) => -(7 + s * (i + 1) + j * 11)],
  ['diverging', 6, 3, 'Net migration', 'Nettotilflytning', (i, j, s) => (i - 2) * s + (1 - j) * 13],
  ['flat', 4, 1, 'Staff on duty', 'På vagt', (i, j, s) => 12 + s],
  ['zeros', 3, 1, 'Cancellations', 'Aflysninger', () => 0],
  ['gaps', 9, 2, 'Temperature change', 'Temperaturændring', (i, j, s) =>
    (i + j) % 4 === 1 ? null : ((s * (i + 3) + 7 * j) % 39 - 20) / 10],
  ['tiny', 5, 1, 'Measurement error', 'Målefejl', (i, j, s) => (i * s - 11) / 10000],
  ['millions', 8, 2, 'Annual revenue', 'Årlig omsætning', (i, j, s) => 8120000 + (i + j * 2) * s * 1100000],
  ['offset', 6, 1, 'Meter reading', 'Målerstand', (i, j, s) => 123450 + i * s / 10],
  ['outlier', 12, 1, 'Waiting time', 'Ventetid', (i, j, s) => i === 1 ? s * 1000 : s + i * 2],
  ['xml', 4, 2, 'R&D < 5 "days"', 'FoU < 5 "døgn" & år', (i, j, s) => s * (i + 1) - 5 * j],
  ['dense', 12, 3, 'Passenger counts', 'Passagertal', (i, j, s) => 100 + ((i + 3) * s + 31 * j) % 97],
  ['wide', 5, 8, 'Regional exports', 'Regional eksport', (i, j, s) => (i + 3) * s + j * (i + 2)],
  ['sparse', 7, 3, 'Sample results', 'Stikprøver', (i, j, s) =>
    (i + j) % 3 === 0 || (i === 4 && j !== 1) ? null : (i - 1) * s - 3 * j],
  ['long', 6, 2, 'Monthly changes in the number of registered households by district',
    'Månedlig ændring i antallet af registrerede husstande fordelt på bydele', (i, j, s) => s * (i - j) - 8],
  ['percent', 8, 3, 'Renewable energy', 'Vedvarende energi', (i, j, s) => ((i * 121 + j * 241 + s) % 1001) / 10]
];

function* datasets() {
  for (const [k, type] of kinds.entries()) {
    for (const [r, [id, rows, count, en, da, value]] of recipes.entries()) {
      const locale = (r + k) % 2 ? 'da' : 'en';
      const danish = locale === 'da';
      const temporal = ['line', 'area', 'slope'].includes(type);
      const n = type === 'slope' ? 2 : id === 'dense' && (temporal || type === 'scatter') ? 241 : id === 'zeros' ? rows + k : rows;
      const seed = k + r + 3;
      const categories = Array.from({ length: n }, (_, i) => {
        if (id === 'xml') return ['A & B', 'C < D', "E's", 'F > G'][i];
        if (id === 'long') return (danish ? 'Skoledistrikt ved ' : 'School district of ') + locations[locale][i];
        if (temporal || n > 12) return String(2010 + i);
        return locations[locale][i];
      });
      const series = Array.from({ length: count }, (_, j) => ({
        name: id === 'xml' ? ['A&B', 'C < D'][j] : regions[locale][j],
        values: categories.map((_, i) => value(i, j, seed))
      }));
      const spec = {
        type, locale, theme: themes[(r + k) % themes.length], title: danish ? da : en,
        subtitle: r % 3 ? (danish ? 'Fordelt på regioner' : 'By region') : '',
        source: danish ? 'Testdata' : 'Synthetic data',
        note: id === 'gaps' ? (danish ? 'Manglende målinger' : 'Some readings missing') : '',
        prefix: id === 'millions' && !danish ? '$' : '',
        unit: id === 'percent' ? '%' : id === 'gaps' ? '°C' : id === 'millions' && danish ? ' kr.' : '',
        zero: ['growth', 'debt'].includes(id), labels: id !== 'dense',
        highlight: id === 'outlier' ? 1 : -1,
        categories, series
      };
      if (type === 'scatter') spec.xs = categories.map((_, i) => i * i + i * 3 - seed);
      yield { id: [type, id, locale].join('-'), spec };
    }
  }
}

module.exports = { datasets, sizes };
