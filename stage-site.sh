#!/bin/sh
set -eu
cd "$(dirname "$0")"
out=${1:-_site}
mkdir -p "$out" build
# Recover the exact Blood engine shipped in the offline editor on CI.
node <<'JS'
const fs = require('node:fs');
const match = fs.readFileSync('Grammar.html','utf8').match(/const binary = "([a-zA-Z0-9+/=]+)";/);
if (!match) throw Error('Missing embedded engine');
const wasm = Buffer.from(match[1], 'base64');
const path = 'build/chartur.wasm';
if (fs.existsSync(path) && !fs.readFileSync(path).equals(wasm)) throw Error('Rebuild Grammar.html before staging');
fs.writeFileSync(path,wasm);
JS
node build-module.cjs
node tests/module.cjs --node
cp site/* Chartur.html Grammar.html Reversal.html build/chartur.mjs build/chartur.js web/grammar-examples.json "$out/"
