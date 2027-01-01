# Chartur 0.7 verification

The interactive guide uses positions from the Blood renderer and values from the data table. Lines may use fewer visible vertices than observations. Keyboard traversal keeps every row, including empty values and coincident x positions.

In each of Chromium, Firefox and WebKit the browser sweep checked 129 layouts, 324 panels, 7,071 row selections, 3,306 simulated mark hits and 5,400 line and band vertices. The largest measured alignment difference was below 0.055 CSS pixels. The sweep combines browser hit testing with synthetic pointer events. It covers interleaved facets, collapsed lines, scale changes and live resizes. For a manual check, [open the second example](https://mikkelkrogsholm.github.io/chartur/quickstart.html) and select Wednesday. The reading is 60 visits and the estimate is about 85.43.

All 674 reference SVGs and reports match 0.6.0 byte for byte. The 1,000-table check covered 140,789 numeric or missing cells and 30,579 independently calculated values. The grammar suite ran 3,021 renders. The layout planner fit all labels in 491 of 500 cases. The engine grew from 611,757 to 617,461 bytes. Both interaction and table generation are opt-in. The exported SVG stays static.

Run the following with the [browser prerequisites](../README.md#build-and-verify) and a separately built 0.6.0 engine.

```sh
CHARTUR_PREVIOUS_WASM=/path/to/0.6.0.wasm ./verify.sh
node tests/inspect-sweep.cjs
./stage-site.sh
```
