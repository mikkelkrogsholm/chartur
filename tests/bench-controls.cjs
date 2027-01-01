'use strict';

// Hand-written control chart and deliberate faults. This also runs without
// a Chartur build, so changes to the inspector can be tested independently.
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const inspect = require('./bench-browser.cjs');
const check = require('./bench-geometry.cjs');

const spec = {
  type: 'line', title: 'Control & test', width: 360, height: 420,
  prefix: '', unit: '', locale: 'en', categories: ['A', 'B', 'C', 'D'],
  series: [{ name: 'Control', values: [-1, 0, null, 1] }]
};
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="420" viewBox="0 0 360 420" role="img" lang="en">
<title>Control &amp; test</title><desc>Control, negative, zero, missing, positive</desc>
<text data-tick="-1" x="20" y="365">-1</text>
<text data-tick="1" x="20" y="65">1</text>
<rect width="360" height="420" fill="white"/>
<path d="M60 60L330 60" stroke="gray"/>
<path d="M60 360L330 360" stroke="gray"/>
<text data-category="0" x="60" y="392">A</text>
<text data-category="3" x="330" y="392">D</text>
<g data-series="0">
  <path data-line="0" d="M60 360L150 210M330 60" fill="none" stroke="black"/>
  <circle data-row="3" cx="330" cy="60" r="3"/>
</g></svg>`;

async function main() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    async function audit(source) {
      const dom = await page.evaluate(inspect, source);
      if (dom.errors.length) throw Error(dom.errors.join('\n'));
      const report = {
        type: 'line', width: 360, height: 420, rows: 4, missing: 1, series: 1, marks: 3,
        warnings: [], annotationsPlaced: 0, bytes: Buffer.byteLength(source), domain: [-1, 1], ticks: [-1, 1],
        plot: { x: 60, y: 60, width: 270, height: 300 }
      };
      check(spec, source, report, dom);
    }
    await audit(svg);
    await assert.rejects(audit(svg.replace('stroke="black"', 'stroke="#aaa"')), /Contrast marks/);
    await assert.rejects(audit(svg.replace('<text ', '<text fill="#aaa" ')), /Contrast text/);
    await assert.rejects(audit(svg.replace('&amp;', '&')), /Invalid SVG XML/);
    await assert.rejects(audit(svg.replace('role="img"', '')), /Expected role/);
    await assert.rejects(audit(svg.replace('y="65"', 'y="365"')), /Overlap/);
    await assert.rejects(audit(svg.replace('x="20"', 'x="-2"')), /Overflow/);
    await assert.rejects(audit(svg.replace('>-1<', '>1<')), /Tick -?1/);
    await assert.rejects(audit(svg.replace('M330', 'L330')), /Line 0 command/);
    await assert.rejects(audit(svg.replace('M60 360L150', 'M60 350L150')), /Line 0 command/);
    await assert.rejects(audit(svg.replace('r="3"', 'r="0"')), /isolated observation/);
    console.log('Valid control passed and all injected errors detected');
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
