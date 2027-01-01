'use strict';

// Executed inside Chromium by page.evaluate. Parse as XML first, since an HTML
// parser would silently repair broken markup in a stand-alone SVG.
module.exports = async function inspect(input) {
  const svg = typeof input === 'string' ? input : input.svg;
  const xml = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const root = xml.documentElement;
  const parseError = xml.querySelector('parsererror');
  if (parseError || root.localName !== 'svg' || root.namespaceURI !== 'http://www.w3.org/2000/svg') {
    return { errors: ['Invalid SVG XML: ' + (parseError?.textContent || root.nodeName).slice(0, 160)] };
  }
  const errors = [];
  if (xml.querySelector('script, foreignObject, iframe, image, a, use') ||
      [...xml.querySelectorAll('*')].some(el => [...el.attributes].some(a => /^on/i.test(a.name)))) {
    return { errors: ['Unexpected active or external content'] };
  }
  const title = root.querySelector(':scope > title');
  const desc = root.querySelector(':scope > desc');
  if (root.getAttribute('role') !== 'img') errors.push('Expected role="img"');
  if (!title?.textContent.trim()) errors.push('Missing accessible title');
  if (!desc?.textContent.trim()) errors.push('Missing accessible description');
  const ids = [...xml.querySelectorAll('[id]')].map(e => e.id);
  if (new Set(ids).size !== ids.length) errors.push('Duplicate SVG id');
  for (const attr of ['aria-labelledby', 'aria-describedby']) {
    for (const id of root.getAttribute(attr)?.trim().split(/\s+/) || []) {
      if (!id || !xml.getElementById(id)?.textContent.trim()) errors.push('Broken ' + attr + ' reference: ' + id);
    }
  }

  const chart = document.importNode(root, true);
  document.body.replaceChildren(chart);
  const bounds = chart.getBoundingClientRect();
  await document.fonts.ready;
  const texts = [...chart.querySelectorAll('text')].filter(el => el.textContent.trim());
  const labels = texts.map(el => {
    const rect = el.getBoundingClientRect();
    const x = rect.left - bounds.left, y = rect.top - bounds.top;
    const text = el.textContent;
    const style = getComputedStyle(el);
    if (!rect.width || !rect.height || style.visibility !== 'visible' || style.opacity === '0') {
      errors.push('Invisible text ' + JSON.stringify(text));
    }
    const overflow = Math.max(-x, -y, rect.right - bounds.right, rect.bottom - bounds.bottom);
    if (overflow > 0) errors.push('Overflow ' + overflow.toFixed(2) + 'px: ' + JSON.stringify(text));
    return {
      x, y, right: rect.right - bounds.left, bottom: rect.bottom - bounds.top, text,
      role: el.dataset.role, annotation: el.dataset.annotation
    };
  });
  for (let i = 0; i < labels.length; i++) {
    const a = labels[i];
    for (const b of labels.slice(i + 1)) {
      const w = Math.min(a.right, b.right) - Math.max(a.x, b.x);
      const h = Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y);
      if (w > 0 && h > 0) {
        errors.push('Overlap ' + w.toFixed(2) + '×' + h.toFixed(2) + 'px: ' + JSON.stringify([a.text, b.text]));
      }
    }
  }
  // Test primary marks against the canvas after compositing their opacity.
  // Filled areas have a separate, opaque boundary path. Grid, leader lines
  // and area shading do not carry the values by themselves.
  const rgb = color => color.match(/[\d.]+/g).slice(0, 3).map(Number);
  const canvasFill = getComputedStyle(chart.querySelector(':scope > rect') || chart).fill;
  const bg = rgb(canvasFill);
  function luminance(channels) {
    return channels.reduce((sum, channel, i) => {
      const c = channel / 255;
      const linear = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      return sum + [0.2126, 0.7152, 0.0722][i] * linear;
    }, 0);
  }
  const background = luminance(bg);
  const contrast = {};
  const failures = new Set();
  for (const el of chart.querySelectorAll('text, [data-line], rect[data-row], circle[data-row], circle[data-pin], path[data-reference], path[data-link]')) {
    const style = getComputedStyle(el);
    const stroke = el.localName === 'path' || (el.localName === 'circle' &&
      style.fill === canvasFill && Number.parseFloat(style.strokeWidth) > 0);
    const color = stroke ? style.stroke : style.fill;
    const alpha = style.opacity * (stroke ? style.strokeOpacity : style.fillOpacity);
    const group = el.localName === 'text' ? 'text' : 'marks';
    const target = group === 'marks' ? 3 : 4.5;
    const foreground = luminance(rgb(color).map((v, i) => alpha * v + (1 - alpha) * bg[i]));
    const ratio = (0.05 + Math.max(foreground, background)) / (0.05 + Math.min(foreground, background));
    contrast[group] = Math.min(contrast[group] ?? Infinity, ratio);
    if (ratio < target) {
      failures.add('Contrast ' + group + ' ' + ratio.toFixed(3) + ' < ' + target + ': ' + color + ' α=' + alpha);
    }
  }
  // Difference regions change the background on one side of each
  // boundary. Check the actual composite against both line colors.
  for (const region of chart.querySelectorAll('path[data-lead]')) {
    const style = getComputedStyle(region);
    const alpha = style.opacity * style.fillOpacity;
    if (alpha <= 0 || style.fill === 'none') errors.push('Invisible difference fill');
    const shade = rgb(style.fill).map((v, i) => alpha * v + (1 - alpha) * bg[i]);
    const level = luminance(shade);
    for (const line of chart.querySelectorAll('path[data-line]')) {
      const color = getComputedStyle(line).stroke;
      if (line.dataset.line === region.dataset.lead && style.fill !== color) errors.push('Wrong leader color');
      const stroke = luminance(rgb(color));
      const ratio = (0.05 + Math.max(level, stroke)) / (0.05 + Math.min(level, stroke));
      contrast.boundary = Math.min(contrast.boundary ?? Infinity, ratio);
      if (ratio < 3) failures.add('Line on shaded difference ' + color + ': ' + ratio.toFixed(3) + ' < 3');
    }
  }
  errors.push(...failures);
  if (input.textOnly) return { errors, texts: labels.length };
  // Use browser coordinates so an unexpected transform on a group is
  // reflected in the measured geometry as well.
  const collect = (selector, read) => [...chart.querySelectorAll(selector)].map(el => {
    const r = el.getBoundingClientRect();
    return {
      series: el.closest('[data-series]')?.dataset.series, row: el.dataset.row,
      x: r.x - bounds.left, y: r.y - bounds.top, w: r.width, h: r.height, ...read(el)
    };
  });
  const segment = el => {
    const first = el.getPointAtLength(0).matrixTransform(el.getCTM());
    const last = el.getPointAtLength(el.getTotalLength()).matrixTransform(el.getCTM());
    return { x1: first.x, y1: first.y, x2: last.x, y2: last.y };
  };
  const readTick = el => ({
    value: el.dataset.tick ?? el.dataset.xtick, text: el.textContent,
    anchorX: el.x.baseVal[0].value, anchorY: el.y.baseVal[0].value
  });
  return {
    callouts: collect('rect:has(+ text[data-role="annotation"]), rect:has(+ text[data-role="reference"])',
      el => ({ index: el.nextElementSibling.dataset.annotation ?? 'reference' })),
    pins: collect('circle[data-pin]', el => ({
      index: el.dataset.pin, leader: segment(el.previousElementSibling)
    })),
    references: collect('path[data-reference]', el => ({ value: Number(el.dataset.reference) })),
    links: collect('path[data-link]', el => ({ index: el.dataset.link, ...segment(el) })),
    bars: collect('rect[data-row]', () => ({})),
    circles: collect('[data-series] circle', () => ({})),
    paths: collect('[data-line],[data-area],[data-lead]', el => ({
      lead: el.dataset.lead,
      line: el.dataset.line, area: el.dataset.area, d: el.getAttribute('d'),
      matrix: ['a', 'b', 'c', 'd', 'e', 'f'].map(key => el.getCTM()[key])
    })),
    categories: collect('text[data-category]', el => ({ index: el.dataset.category, text: el.textContent })),
    rules: collect('path:not([data-line],[data-area])', () => ({})),
    ticks: collect('text[data-tick]', readTick),
    xTicks: collect('text[data-xtick]', readTick),
    groups: [...chart.querySelectorAll('g[data-series]')].map(el => el.dataset.series),
    seriesLabels: [...chart.querySelectorAll('text[data-role="legend"],text[data-role="direct"]')].map(e => e.textContent),
    errors, contrast, labels, lang: root.getAttribute('lang'), title: title?.textContent, desc: desc?.textContent,
    width: bounds.width, height: bounds.height, viewBox: root.getAttribute('viewBox')
  };
};
