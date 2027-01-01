#!/bin/sh
set -eu
cd -- "$(dirname -- "$0")"
./build.sh
./tests/consumer.sh
node tests/cookbook.cjs
node tests/compact.cjs
node tests/schema.cjs
node tests/grammar-schema.cjs
node tests/calendar.cjs
node tests/calendar-sweep.mjs
node tests/recipes.cjs
node tests/grammar.cjs
node tests/grammar.cjs --capacity
node tests/bench-numbers.cjs
node tests/bench-controls.cjs
node tests/bench.cjs
for suite in stress annotations dumbbell difference gallery; do
    node tests/bench.cjs "--$suite"
done
node tests/fit.cjs
node tests/fit-extra.cjs
node tests/bench-text.cjs
node tests/page.cjs
node tests/studio.cjs --screenshots
node tests/module.cjs
node tests/element.cjs
node tests/table.cjs
node tests/inspect.cjs
node tests/link.cjs
node tests/table-sweep.cjs
node tests/grammar-studio.cjs --screenshots
node tests/calendar-studio.cjs
node tests/embedded.cjs
node tests/reversal.cjs
if [ -n "${CHARTUR_PREVIOUS_WASM:-}" ]; then
    node tests/compatibility.cjs "$CHARTUR_PREVIOUS_WASM"
fi
