#!/bin/sh
set -eu
cd -- "$(dirname -- "$0")"
./build.sh
./tests/consumer.sh
node tests/cookbook.cjs
node tests/compact.cjs
node tests/schema.cjs
node tests/bench-numbers.cjs
node tests/bench-controls.cjs
node tests/bench.cjs
for suite in stress annotations dumbbell difference gallery; do
    node tests/bench.cjs "--$suite"
done
node tests/fit.cjs
node tests/bench-text.cjs
node tests/page.cjs
node tests/studio.cjs --screenshots
node tests/module.cjs
