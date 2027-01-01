# Chartur 0.6 verification

An optional data table lives beside the embedded SVG. It keeps the original row order, including interleaved facets. Statistical layers append the plotted values. For example, a three-observation rolling mean shows a missing result in the first two rows of every group. A line and its corresponding dots share a column.

- **1,000 tables**. We checked 140,789 numeric or missing cells. These included 30,579 calculated results, independently recomputed from the source values in JavaScript. Every SVG and report matched a render without the table.
- **3,021 grammar renders**. The seven direct examples and 1,000 seeded datasets ran at three widths. All 7,545 panels passed.
- **674 existing charts**. SVGs and reports matched the 0.5.0 engine byte for byte. The planner still fitted every label in 491 of 500 cases.
- **Three browsers**. Chromium, Firefox and WebKit exercised the element and module, keyboard navigation, scroll position, responsive layout, escaped labels, updates, failed imports and cleanup.

The extra WebAssembly code increased the engine from 599,806 to 611,757 bytes. Table generation is opt-in. The table shows selected columns and plotted statistics. Keep the original file if you need unused input columns.

Run `CHARTUR_PREVIOUS_WASM=/path/to/0.5.0.wasm ./verify.sh` after building the previous tag separately. For just the new tests run `./build.sh`, `node tests/table.cjs` and `node tests/table-sweep.cjs`.
