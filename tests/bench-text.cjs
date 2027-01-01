'use strict';

// Font metrics depend on the browser and installed fonts. Check text and
// contrast separately without relying on Chromium-specific accessibility APIs.
const fs = require('node:fs');
const path = require('node:path');
const browsers = require('playwright-core');
const inspect = require('./bench-browser.cjs');
const { createEngine } = require('../engine.cjs');
const engine = createEngine(fs.readFileSync(path.resolve(__dirname, '../build/chartur.wasm')));

async function run(name) {
  const browser = await browsers[name].launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    await page.route('**/*', route => route.abort());
    let charts = 0, texts = 0, failed = 0;
    for (const suite of ['synthetic', 'stress', 'annotations', 'gallery', 'dumbbell', 'difference']) {
      const cases = require('./cases/' + suite + '.cjs');
      for (const { id, spec, sizes = cases.sizes } of cases.datasets()) {
        for (const [width, height] of sizes) {
          const { svg } = engine({ ...spec, width, height });
          const result = await page.evaluate(inspect, { svg, textOnly: true });
          charts++;
          texts += result.texts || 0;
          if (result.errors.length) {
            failed++;
            console.error(name, id, width, result.errors);
          }
        }
      }
    }
    console.log({ name, version: browser.version(), charts, texts, failed });
    if (failed) process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

async function main() {
  const names = process.argv.slice(2);
  for (const name of names.length ? names : ['firefox', 'webkit']) await run(name);
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
