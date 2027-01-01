# Chartur 0.5 verification

Take the readings on 1, 2 and 11 January. When the x axis uses categories, the gaps have equal width. With `dateX` the second gap spans nine times the first. [Try the example](grammar-input.md#calendar-dates). The same switch is available in Grammar for pasted CSV, TSV and JSON.

| Check | Result |
| --- | --- |
| Existing SVGs and reports against 0.4.0 | 674 identical |
| Date layouts with known answers | 30 passed |
| Seeded calendars with independent UTC dates | 1,200 passed |
| Rendered calendar samples | 172 in each of Chromium, Firefox and WebKit |
| Fit planner | 491 of 500 with every label, unchanged |
| Native Blood | 70 passed |

Run `CHARTUR_PREVIOUS_WASM=/path/to/0.4.0.wasm ./verify.sh` after installing the [development dependencies](../README.md). The reference comes from `build/chartur.wasm` after building the previous tag. Run `node tests/calendar-sweep.mjs` to repeat the date sweep by itself. It compares elapsed days, endpoint ticks, calendar validity, order and uniqueness, then checks the rendered geometry for every seventh case. The browser test also edits dates and checks recovery from invalid input.

The date axis works in days. Lines follow input order. Sort the rows to draw a chronological series. This release adds 7,642 bytes to the compiled WebAssembly engine, from 592,164 to 599,806 bytes in the measured builds.
