'use strict';

const examples = require('../../web/examples.json');
const { sizes } = require('./synthetic.cjs');

// Read the shipping examples directly. Only the viewport changes between
// the original and the three responsive checks for an example.
function* datasets() {
  for (const [i, spec] of examples.entries()) {
    const id = 'gallery-' + (i + 1) + '-' + spec.type;
    const original = [spec.width ?? 960, spec.height ?? 560];
    yield { id, spec, sizes: [original, ...sizes] };
  }
}

module.exports = { datasets };
