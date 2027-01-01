const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, file), 'utf8');
const wasm = fs.readFileSync(path.join(__dirname, 'build/chartur.wasm'));
if (WebAssembly.Module.imports(new WebAssembly.Module(wasm)).length)
  throw new Error('Expected a standalone Blood module.');
const examples = JSON.parse(read('web/examples.json'));
const grammar = read("Grammar.html").replace(wasm.toString("base64"),"__CHARTUR_BINARY__");
const script = [
  "'use strict';",
  'const binary = "' + wasm.toString('base64') + '";',
  'const examples = ' + JSON.stringify(examples).replace(/</g, '\\u003c') + ';',
  "const grammarSource = "+JSON.stringify(grammar).replace(/</g,"\\u003c")+";",
  read('engine.cjs'), read('web/app.js')
].join('\n;\n');
const html = read('web/index.html')
  .replace('/* STYLE */', () => read('web/style.css'))
  .replace('/* APP */', () => script);
fs.writeFileSync(path.join(__dirname, 'Chartur.html'), html);
