'use strict';

// This entire function runs in Chromium. Prepare each library's input before
// starting the clock. Each invocation then creates a fresh static SVG.
module.exports = async function measure({ spec, offset, omitTitles }) {
  const { type, width, height, categories, series, xs } = spec;
  const rows = series.flatMap(({ name, values }) => values.map((value, i) => ({
    category: categories[i], series: name, x: xs?.[i], value
  })));
  const scatter = type === 'scatter';
  const stacked = type === 'stacked';
  const x = scatter ? 'x' : 'category';
  const plotOptions = {
    width, height, ...(!scatter && { x: { domain: categories, type: stacked ? 'band' : 'point' } }),
  };
  const vlSpec = {
    width, height, autosize: { type: 'fit', contains: 'padding' },
    data: { values: rows },
    mark: scatter ? 'point' : stacked ? 'bar' : 'line',
    encoding: {
      x: scatter ? { field: 'x', type: 'quantitative' }
        : { field: 'category', type: 'ordinal', sort: categories },
      y: { field: 'value', type: 'quantitative', ...(stacked && { stack: 'zero' }) },
      color: { field: 'series', type: 'nominal' }
    }
  };

  if (omitTitles) {
    plotOptions.x = { ...plotOptions.x, label: null };
    plotOptions.y = { label: null };
    vlSpec.encoding.x.title = null;
    vlSpec.encoding.y.title = null;
  }

  const render = {
    chartur() { return window.chartur(spec).svg; },
    plot() {
      const mark = stacked ? Plot.barY(rows, { x, y: 'value', fill: 'series' })
        : scatter ? Plot.dot(rows, { x, y: 'value', stroke: 'series' })
          : Plot.line(rows, { x, y: 'value', stroke: 'series' });
      const node = Plot.plot({ ...plotOptions, marks: [mark] });
      if (node.localName !== 'svg') throw Error('Expected a standalone Plot SVG');
      return new XMLSerializer().serializeToString(node);
    },
    async vegaLite() {
      const compiled = vegaLite.compile(vlSpec).spec;
      const view = new vega.View(vega.parse(compiled), { renderer: 'none' });
      try { return await view.toSVG(); }
      finally { view.finalize(); }
    },
  };

  async function inspect(name, svg) {
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    if (doc.querySelector('parsererror') || doc.documentElement.localName !== 'svg') {
      throw Error('Malformed SVG: ' + svg.slice(0, 100));
    }
    const root = document.importNode(doc.documentElement, true);
    document.body.replaceChildren(root);
    await document.fonts.ready;
    const frame = root.getBoundingClientRect();
    const boxes = [];
    for (const el of root.querySelectorAll('text')) {
      const box = el.getBoundingClientRect();
      if (!el.textContent.trim() || !box.width || !box.height ||
          !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const category = !scatter && (name === 'chartur' ? el.hasAttribute('data-category')
        : name === 'plot' ? el.closest('[aria-label="x-axis tick label"]')
          : el.closest('.role-axis[aria-label^="X-axis"] .role-axis-label'));
      boxes.push({ box, label: el.textContent.trim(), category: Boolean(category) });
    }

    let collisions = 0, overflow = 0;
    const examples = [];
    const affected = new Set();
    for (let i = 0; i < boxes.length; i++) {
      const { box: a, label } = boxes[i];
      if (Math.max(frame.left - a.left, frame.top - a.top,
        a.right - frame.right, a.bottom - frame.bottom) > 0.5) {
        overflow++;
        affected.add(boxes[i]);
        if (examples.length < 3) examples.push({ outside: label });
      }
      for (let j = 0; j < i; j++) {
        const b = boxes[j].box;
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (w > 0.5 && h > 0.5) {
          collisions++;
          affected.add(boxes[i]);
          affected.add(boxes[j]);
          if (examples.length < 3) examples.push({ overlap: [label, boxes[j].label] });
        }
      }
    }
    const ticks = boxes.filter(b => b.category);
    const labels = new Set(ticks.map(b => b.label));
    const clear = new Set(ticks.filter(b => !affected.has(b)).map(b => b.label));
    return {
      svgBytes: new TextEncoder().encode(svg).length,
      actualSize: [frame.width, frame.height], texts: boxes.length, collisions, overflow, examples,
      categoryCount: scatter ? 0 : categories.length,
      exactCategories: scatter ? 0 : categories.filter(c => labels.has(c)).length,
      clearCategories: scatter ? 0 : categories.filter(c => clear.has(c)).length,
    };
  }

  const names = Object.keys(render);
  const runs = names.map(() => ({ ms: [] }));
  for (let round = 0; round < 9; round++) {
    for (let j = 0; j < names.length; j++) {
      const index = (j + round + offset) % names.length;
      const start = performance.now();
      const svg = await render[names[index]]();
      const elapsed = performance.now() - start;
      if (round >= 2) runs[index].ms.push(elapsed);
      if (round === 8) runs[index].svg = svg;
    }
  }
  const output = {};
  for (const [i, name] of names.entries()) {
    output[name] = { ms: runs[i].ms, ...await inspect(name, runs[i].svg) };
  }
  document.body.replaceChildren();
  return output;
};
