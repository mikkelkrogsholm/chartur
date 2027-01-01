# Compact line and area charts

Use `compact` when a static line or area chart has several observations per horizontal pixel. The default keeps every valid observation. Compact output preserves peaks and gaps but may change the shape between peaks. For exact paths or later zooming, keep the default or render again at the target width.

Set `"compact": true` in a JSON chart or CSV options object. In a Blood program use `Spec { compact: true }`. For a CSV on the command line, pass the same settings to both commands.

```sh
build/chartur render readings.csv --type line --compact -o readings.svg
build/chartur inspect readings.csv --type line --compact
```

The report's `marks` counts valid observations, `missing` counts missing cells, `vertices` counts retained observations and `omitted` counts skipped observations. Each area vertex counts once even though the fill and outline both use it. A compact chart with `omitted` equal to zero has the original path resolution.

## Selection rule

Chartur computes the scale, labels and plot width using the complete dataset. When rows exceed twice the integer plot width, each series is split into contiguous runs of valid observations. For each run, observations map to horizontal pixel columns using their original row positions. The last row maps to the final column.

Within each occupied column and run, Chartur keeps the first occurrence of the minimum and the first occurrence of the maximum. It also keeps both ends of each run, every isolated observation, the highlighted row in each valid series and every annotation's anchor in its original series. The renderer visits those indices in source order without moving points or averaging values. Missing cells end a run even when both sides of the gap fall in the same column.

This approach places no hard ceiling on output size. Frequent gaps or pinned observations can increase the number of retained vertices. Input parsing, axis selection and the mask still process the source data. The [implementation](../dense.blood) uses one boolean per input cell while selecting vertices.

## 10,000-row check

[The fixture](../tests/compact.cjs) creates two deterministic series of 10,000 rows each at 960 × 560 pixels. It includes adjacent high and low spikes, a long gap, a singleton between missing values, a highlighted row and an annotation. The 112 missing cells leave 19,888 valid observations.

| Chart | Compact | Vertices | SVG bytes | CLI ms | WebAssembly ms |
| --- | --- | ---: | ---: | ---: | ---: |
| Line | Off | 19,888 | 283,178 | 9.82 | 11.03 |
| Line | On | 2,842 | 48,577 | 6.61 | 3.17 |
| Area | Off | 19,888 | 557,208 | 13.72 | 12.01 |
| Area | On | 2,842 | 88,006 | 5.52 | 4.47 |

SVG size fell by 82.8% for the line and 84.2% for the area in this fixture. Native and WebAssembly rendering produced identical SVG bytes and matching reports in all four cases.

The test reads the SVG path commands. It reconstructs source row indices from the x coordinates, checks each point against the raw data within 0.03 pixels, and checks minimum and maximum values per occupied column and run. It verifies run boundaries, ordering, spikes, pins, area closure at zero and the agreement between actual path commands and report counts. It also checks that compact mode leaves the data domain unchanged.

Times are wall-clock medians of five calls per configuration after the correctness checks, on a shared Linux ARM64 host using Blood 0.0.28 and Node.js 24.18.0. The CLI column includes process startup and stdin/stdout transfer. WebAssembly starts from a compiled module and includes a new instance and report decoding per call. Both start with an existing JSON string. Neither includes chart display. The two paths have different overheads and the short run is sensitive to machine load. No timing threshold is enforced.

After building both targets, rerun with the following command.

```sh
node tests/compact.cjs
```

The script also accepts the CLI and WebAssembly paths as its first and second arguments. [Blood tests](../dense_tests.blood) cover the default, gap splitting within a single column, ties, different pins across series and the maximum 10,000 × 8 input shape.
