# Statistical transformations

Each layer can draw the original data or a derived series. Use the same input column more than once to compare observations with their trend. Chartur applies transformations independently within each panel, in source row order, before mapping values to the display scale.

```json
{
  "type": "layers",
  "categories": ["Mon", "Tue", "Wed", "Thu", "Fri"],
  "series": [{"name": "Orders", "values": [4, 8, 6, 10, 5]}],
  "layers": [
    {"mark": "point", "y": "Orders"},
    {"mark": "line", "y": "Orders", "stat": "rolling", "window": 3, "label": "Three-day average"}
  ]
}
```

The first rolling mean appears on Wednesday. It covers Monday through Wednesday and equals 6. The mean is 8 on Thursday and 7 on Friday.

| `stat` | Output at each row | Treatment of missing data |
| --- | --- | --- |
| `identity` | Original reading | Preserves gaps. |
| `mean` | Arithmetic mean for the panel | Ignores missing cells. The constant spans the panel. |
| `median` | Middle reading after sorting valid values, or the average of the middle two | Ignores missing cells. The constant spans the panel. |
| `rolling` | Mean of the last `window` readings, including this row | Requires a complete uninterrupted window. A gap restarts the count. |
| `regression` | Ordinary least squares with an intercept | Fits observed pairs only. Predicts at every supplied x, even where y is missing. |
| `cumulative` | Running sum of observed values | A missing cell leaves a gap. The next valid reading resumes the previous total. |
| `change` | Current value minus the preceding row's value | First row and either missing member of a pair yield a gap. |

## Direct Blood use

```blood
let orders = chartur.Series {name:"Orders", values:[4.0, 8.0, 6.0, 10.0, 5.0]}
let average = chartur.transform_series(orders, [], "rolling", 3)
```

The public function returns a new `Series` with the original name and row count. A nonempty validity vector determines which entries can be read. An empty validity vector means every entry is valid. An all-missing input never produces valid observations. Unsupported statistics, mismatched validity masks, invalid regression x lengths and zero-length windows give no valid output in the direct API.

## Numerical interpretation

Regression uses supplied numeric x coordinates, elapsed days for [calendar dates](grammar-input.md#calendar-dates), or zero-based row indices for categories. A single observed point or a constant observed x yields the horizontal mean. Predictions outside the observed x range are extrapolations. A log or square-root display axis does not change the statistical model. Rolling and change use rows, even if x spacing is irregular.

The calculations use double precision. Compensated addition reduces cancellation in totals and rolling means. The regression centers coordinates and rescales x before calculating covariance. Predictions and sums can still round, and observations with different magnitudes can lose significant digits. See [the implementation](../stats.blood) and [the numerical checks](../stats_tests.blood).

## Reproduce the geometry checks

Install the [browser test prerequisites](benchmark.md), then run these commands from the project directory.

```sh
./build.sh
node tests/grammar.cjs --quick
node tests/grammar.cjs
node tests/grammar.cjs --seed 123
```

The [grammar suite](../tests/grammar.cjs) renders 1,000 deterministic datasets plus gallery charts that use explicit layers without a recipe at 360, 720 and 1,200 pixels. Height grows with the number of panel rows. The quick mode tests one seed per combination of marks and statistics, plus these gallery charts. Use a seed from 0 to 999 to investigate one generated dataset. The single-seed report includes the input specification for reproduction. Each report counts charts with each warning type, so one chart may contribute to several counts. The three modes write `build/grammar-benchmark.json`, `build/grammar-quick.json` and `build/grammar-case.json` respectively.

The suite compares native and WebAssembly SVG byte for byte and checks both reports. It measures text clipping and collisions in Chromium, then queries SVG geometry in the browser. A separate JavaScript calculation derives expected values from the original observations within each facet. It uses direct averages over each window and raw moments for the moderately sized regression fixtures. Blood tests cover larger offsets and cancellation separately.

The comparison checks declared scales, data domains, tick positions, panel boundaries, draw order, bar baselines, point coordinates, missing cells, polygon closure and the position of every path vertex. It allows up to 0.035 pixels of coordinate error for decimal rounding, 0.06 pixels for grouped bar x positions and 0.5 pixels for tick label baselines. Timing measures the first WebAssembly render with a prepared JSON string. It excludes drawing in the browser and the additional native process checks.

For a single large composition run `node tests/grammar.cjs --capacity`. This checks 10,000 rows, eight series, eight layers and twelve interleaved facets on one 1,800 × 1,500 canvas. The test includes a 132-row rolling window and writes `build/grammar-capacity.json`. Its elapsed time includes the cold first call, so it is only a smoke measurement.

## Reading the evidence

Each seed selects one of twenty layer combinations and generates values, unequal panel lengths, locales and themes. The generator interleaves rows from up to four groups, exercises linear, signed square-root and logarithmic scales, and deliberately leaves readings missing. A gap warning is expected when a cell is empty. A density warning means Chartur hid some horizontal labels to prevent a collision. Check both `summary.warningCharts` and `summary.failed` in the report.

The test projects independently calculated values through the reported shared domains. That verifies placement within the reported limits, including whether the domain contains the data. A different domain, tick interval or set of labels might still tell the story better. The text checks compare browser rectangles, which depend on installed fonts. They do not measure ink overlap, every possible combination of layers, how easy a particular palette is to distinguish or whether a statistical model is appropriate for the data.

Use finite values with the [input limits](grammar-input.md) in the direct API. Missing cells in a typed series need a false entry in `valid`. Keep numeric placeholders out of your own calculations. Extremely small log values and domains that collapse at floating-point precision require rescaling. A fitted trend through a gap is an estimate. Include the observed point layer and a distinct label for the fit when that distinction matters.
