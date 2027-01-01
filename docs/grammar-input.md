# Chartur grammar input

A layered chart uses `"type": "layers"`. The [grammar schema](../grammar.schema.json) is a standalone JSON Schema Draft 2020-12 document. Its root validates a complete chart. Use the `#/$defs/csvOptions` fragment when the data comes from a separate CSV or TSV file. The original [simple chart schema](../chartur.schema.json) still covers the ten single-chart types.

## A complete chart

Save this as `orders.json`. The two regions share a value scale. The mean is calculated independently for each region. Chartur reads the rows in their original order within each panel, even when regions are interleaved.

```json
{
  "type": "layers",
  "title": "Orders by region",
  "source": "Illustrative data",
  "columns": 2,
  "facet": ["North", "South", "North", "South", "North", "South"],
  "categories": ["Mon", "Mon", "Tue", "Tue", "Wed", "Wed"],
  "series": [{ "name": "Orders", "values": [15, 29, 22, 25, 30, 21] }],
  "layers": [
    { "mark": "bar", "y": "Orders", "color": "#2459B4" },
    { "mark": "line", "y": "Orders", "stat": "mean", "label": "Regional mean", "dashed": true }
  ]
}
```

```sh
build/chartur inspect orders.json
build/chartur render orders.json -o orders.svg
```

Use `categories` for equally spaced rows. For measurements at irregular intervals use `xs`, an array of numeric coordinates. With `xs`, optional category labels default to formatted x values. The input must use the same row count for each series, categories, numeric coordinates and facet names. Use `null` for a missing reading. A numeric zero is a reading.

## Calendar dates

In **Grammar**, try the **Calendar** example. In **Layers** or **Data**, choose **Categories** for equally spaced readings or **Calendar days** to reveal the long summer gap. In **Data**, edit dates in `YYYY-MM-DD` format. Invalid dates leave the last valid chart and table intact. Save **JSON** to reopen your editable chart, or export **SVG** or **HTML**.

**Open file** also accepts CSV and TSV with a header row. Put labels in the first column and one to eight numeric series in the remaining columns. Grammar opens them as line layers with equal spacing. Select **Calendar days** for dates. To choose another column, start with a line chart in Studio, select the columns there and choose **Edit as layers**. Switching spacing converts a line, area or scatter recipe to individual layers and keeps the overlays. Bars and other categorical recipes require equally spaced categories. Numeric X charts keep their numeric axis.

Set `dateX` to `true` to space observations by elapsed calendar days. In this example the first two points are one day apart. The third is nine days later, so the second gap is nine times wider.

```json
{
  "type": "layers",
  "dateX": true,
  "categories": ["2024-02-28", "2024-02-29", "2024-03-09"],
  "series": [{ "name": "Visits", "values": [16, 22, 31] }],
  "layers": [
    { "mark": "line", "y": "Visits" },
    { "mark": "point", "y": "Visits" }
  ]
}
```

For CSV, use the same setting and select the date column with `x`. Try the [survey dates](../examples/grammar/calendar.csv) and [settings](../examples/grammar/calendar.json) from the project root.

```sh
build/chartur render examples/grammar/calendar.csv --spec examples/grammar/calendar.json -o build/calendar.svg
build/chartur inspect examples/grammar/calendar.csv --spec examples/grammar/calendar.json
```

The [JavaScript module](web.md) accepts the same input through `render(settings, csv)`, `fit(settings, csv)` and `html(settings, csv)`. In Blood, set `Spec.date_x` to `true`, supply dates in `Chart.categories` and leave `xs` empty. Parsed charts cache day coordinates in `xs`. Clear that vector if you edit their dates.

- Use exactly `YYYY-MM-DD` from `0000-01-01` to `9999-12-31`. The renderer checks Gregorian leap years and month lengths. Times, offsets and surrounding spaces are invalid. Errors identify the row and zero-based byte offset within the cell. The CSV header counts as row one.
- Use explicit line, point, area, band and rule layers or the scatter recipe. Keep `xs` out of JSON and leave `numericX` off in CSV. Without `dateX`, date strings remain equally spaced categories.
- Panels share one date range. Repeated dates share an x position. Lines connect rows in input order, so sort the source if the line should run chronologically. Regression uses elapsed days. Rolling windows still count rows.
- `inspect` reports `dateTicks` as ISO strings and `xDomain` as days from 1970-01-01. The first and last dates anchor the axis. A single distinct date has one centered tick with half a day of padding on either side. Wider layouts can show additional days or month boundaries. Each SVG tick has an ISO `data-date` and a numeric `data-xtick`. The HTML table preserves the original dates.

## A reusable specification with CSV data

Run these commands from the project root after building. The [example CSV](../examples/temperatur.csv) has a semicolon separator, decimal commas and a missing April reading. The line recipe draws both temperature series. The rule shows the freezing point. The same settings file works with another CSV containing the same column names.

```sh
cat >build/weather-options.json <<'JSON'
{
  "type": "layers",
  "recipe": "line",
  "title": "Monthly temperature",
  "source": "Illustrative data",
  "x": "Måned",
  "y": "Kyst,Indland",
  "unit": " °C",
  "layers": [
    { "mark": "rule", "value": 0, "label": "Freezing point", "dashed": true }
  ]
}
JSON
build/chartur inspect examples/temperatur.csv --spec build/weather-options.json
build/chartur render examples/temperatur.csv --spec build/weather-options.json -o build/weather.svg
build/chartur fit - --spec build/weather-options.json < examples/temperatur.csv
build/chartur html examples/temperatur.csv --spec - < build/weather-options.json > build/weather.html
```

Only one input may read from stdin. With `--spec`, put all chart options in the settings file. The output path still uses `-o`. An empty data file is an error. Without `--spec`, ordinary CSV flags such as `--type bar` work as before. In Blood, use `chartur.parse_request(options, csv)` with a nonempty CSV string.

## Bind CSV columns to panels and marker area

The CSV selector `x` defaults to the first non-facet column. The selector `y` is a comma-separated list that defaults to every column except `x` and `facetBy`. Quote a column name that contains a comma using CSV quoting inside the string. The layer channels `y`, `y2` and `size` each refer to a single selected series.

`facetBy` reads panel labels from a CSV column. It cannot be combined with a parallel `facet` array. Use `numericX: true` to plot irregularly spaced numeric x coordinates without a recipe. The scatter recipe assumes numeric coordinates unless `dateX` is enabled. Bar layers and other recipes require categorical positions.

This example plots four shipments across two panels. The two shipments of nine units have equal marker areas. The 36-unit shipment has four times the area and twice the radius.

```sh
cat >build/shipments.csv <<'CSV'
Region,Hour,Distance,Units
East,1,7,9
East,3,8,36
West,1,2,4
West,4,6,9
CSV
cat >build/shipments-options.json <<'JSON'
{
  "type": "layers",
  "title": "Shipment volume by region",
  "source": "Illustrative data",
  "x": "Hour",
  "numericX": true,
  "facetBy": "Region",
  "y": "Distance,Units",
  "xLabel": "Hour",
  "yLabel": "Distance (km)",
  "layers": [{ "mark": "point", "y": "Distance", "size": "Units" }]
}
JSON
build/chartur render build/shipments.csv --spec build/shipments-options.json -o build/shipments.svg
build/chartur inspect build/shipments.csv --spec build/shipments-options.json
```

Only point layers can bind `size`. All sized layers must use the same series. Chartur maps the original size values to marker area on one shared scale across panels. A statistic on the layer changes the y positions. The size values stay in source-row order. Zero or missing sizes suppress the corresponding markers. Negative sizes are errors. At least one plotted measurement must have a positive representable size. Inspect `sizeScale` for the bound field, largest visible measurement and maximum radius.

## Layer reference

Layer order is paint order, starting with the recipe if present.

| Mark | Required channels | Meaning |
| --- | --- | --- |
| `line` | `y` | Connect observations in row order |
| `point` | `y` | Place a marker per valid reading |
| `area` | `y` | Fill to zero |
| `bar` | `y` | Draw bars from zero at categorical positions |
| `band` | `y`, `y2` | Fill from the lower to the upper series |
| `rule` | `value` | Draw a fixed value across each panel |

- Use `label` to name a layer and `color` for a six-digit `#RRGGBB` override. Check custom colors for contrast with the selected theme. Lines and rules support `dashed: true`.
- Data layers support `stat` values `identity`, `mean`, `median`, `regression`, `change`, `cumulative` and `rolling`. Only rolling takes a `window` of 1–10,000 rows, default three. Both channels of a band receive the same transformation. See [statistics](stats.md) for missing data behavior.
- The value `scale` defaults to `linear`. The `sqrt` scale preserves signs. The `log` scale requires strictly positive transformed values and rules. It excludes zero baselines, including bars, stacked columns and areas.
- Use one to eight layers, or start with any of the ten simple chart types as a `recipe`. With a recipe the combined number of series and extra layers may not exceed eight. Explicit layers may then be omitted. Horizontal, dot and dumbbell recipes accept only point and rule overlays. Scatter requires numeric coordinates or calendar dates. Difference and dumbbell need two series. Slope takes two rows per panel.
- Facets follow first appearance. Use up to twelve distinct names and set `columns` from one to four. Chartur can reduce the column count at narrower widths. Increase height if a panel cannot fit.
- Use a rule layer instead of the simple chart's `reference` option. Compact paths, row highlights and note annotations are unavailable in layered charts. Set `labels` to false to hide the legend.

## Validation

The combined input limit is 4 MiB of UTF-8. Duplicate JSON fields and unknown options are errors. Names must resolve to unique series. A schema validator can check structure but cannot enforce all data-dependent constraints, including matching row counts, valid bindings, noncrossing band edges after transformations and available panel space. Run `inspect` on the actual input and check the report's warnings. The CLI writes errors to stderr as JSON and returns a nonzero exit status.

Run `node tests/grammar-schema.cjs` with the [test prerequisites](../README.md#build-and-verify) to verify structural and runtime checks across native Blood and WebAssembly.
