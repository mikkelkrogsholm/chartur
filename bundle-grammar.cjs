'use strict';

const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const wasm = fs.readFileSync(path.join(__dirname, 'build/chartur.wasm'));
if (WebAssembly.Module.imports(new WebAssembly.Module(wasm)).length)
  throw new Error('Expected an independent Blood module.');
const examples = JSON.parse(read('web/grammar-examples.json'));
const script = [
  "'use strict';",
  'const binary = "' + wasm.toString('base64') + '";',
  'const examples = ' + JSON.stringify(examples).replace(/</g, '\\u003c') + ';',
  read('engine.cjs'), read('web/grammar.js')
].join('\n;\n');
const html = read('web/grammar.html')
  .replace('/* STYLE */', () => read('web/grammar.css'))
  .replace('/* APP */', () => script);
fs.writeFileSync(path.join(__dirname, 'Grammar.html'), html);
