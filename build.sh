#!/bin/sh
set -eu
cd -- "$(dirname -- "$0")"
mkdir -p build
blood check
blood test
blood lint
blood build chartur_cli.main -o build/chartur
./wasm.sh
node bundle.cjs
node build-module.cjs
./cli/check.sh
node tests/parity.cjs
