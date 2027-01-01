#!/bin/sh
set -eu
cd -- "$(dirname -- "$0")"
mkdir -p build
blood check --frozen
blood test --frozen
blood lint --frozen
blood build --frozen chartur_cli.main -o build/chartur
./wasm.sh
node bundle-grammar.cjs
node bundle.cjs
node build-module.cjs
node examples/grammar/reversal.cjs
./cli/check.sh
node tests/parity.cjs
