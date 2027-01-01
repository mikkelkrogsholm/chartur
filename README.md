# Chartur 0.8.1

[![Chartur — Make a chart, layer by layer](site/cover.png)](https://mikkelkrogsholm.github.io/chartur/)

[**Open Studio ↗**](https://mikkelkrogsholm.github.io/chartur/Chartur.html) · [**Explore Grammar ↗**](https://mikkelkrogsholm.github.io/chartur/Grammar.html) · [**Download offline ZIP**](https://github.com/mikkelkrogsholm/chartur/releases/download/v0.8.1/Chartur.zip) · [**Embed a chart**](https://mikkelkrogsholm.github.io/chartur/#embed)

**A Grammar of Graphics in [Blood](https://blood-lang.org/) (blood-lang).** Turn CSV or JSON into responsive SVG charts. Start with a chart recipe, add layers, then split the same view across groups. The native CLI, web module and offline editors all use the same Blood renderer.

[Downloads](https://github.com/mikkelkrogsholm/chartur/releases/latest) · [Blood API](docs/builder.md) · [Web API](docs/web.md) · [Layered JSON](docs/grammar-input.md) · [0.4 engine verification](docs/verification-04.md)

[**Try the label demo**](https://mikkelkrogsholm.github.io/chartur/#fit) · Switch between narrow columns, horizontal bars and the size Chartur recommends. In the 500-chart test, full label coverage rose from 447 to 491 charts.

## One selection, two charts

[How much detail fits in 500 kB?](https://mikkelkrogsholm.github.io/chartur/linked.html) Select Harbor to see file size and color error move together. These are measurements from [Kontur](https://github.com/mikkelkrogsholm/kontur/blob/v0.16.0/docs/fit.md).

Give both elements `link="kontur"` or pass `{ link: 'kontur' }` to each `mount`. The two charts can use different row orders. The label, date or numeric x value must match uniquely in the same facet. A missing or ambiguous match leaves the other chart clear. [Matching rules](docs/web.md#compare-charts-at-the-same-x).

## Where does Wednesday sit on the trend?

[Point at Wednesday in the second chart](https://mikkelkrogsholm.github.io/chartur/quickstart.html) or focus the chart and use the arrow keys. You will see 60 visits alongside the fitted estimate of about 85. Press Escape to dismiss the reading.

Add `inspect` to a chart element or pass `{ inspect: true }` to `mount`. The guide follows the plotted coordinates. Keyboard navigation includes repeated positions and gaps. [How we checked the alignment](docs/verification-07.md).

## Read the values behind a trend

[Open the two examples](https://mikkelkrogsholm.github.io/chartur/quickstart.html) and choose **View data**. The second table pairs each observation with its fitted value. Press Enter to open the table and Tab to reach its scrollable region.

Use the `table` attribute in HTML or `mount(host, spec, { table: true })` in JavaScript. The same Blood code that plots each panel supplies its calculated values. [Table behaviour](docs/element.md#read-the-values) · [Verification](docs/verification-06.md)

## Show the gap between readings

Try **Calendar** in [Grammar](https://mikkelkrogsholm.github.io/chartur/Grammar.html). Switch **X spacing** from **Categories** to **Calendar days**. The empty summer weeks appear between the same two observations. [Use your own dates](docs/grammar-input.md#calendar-dates) · [See the checks](docs/verification-05.md)

## Embed a chart with one file

[**Download chartur.js**](https://mikkelkrogsholm.github.io/chartur/chartur.js) · [Live examples](https://mikkelkrogsholm.github.io/chartur/quickstart.html) · [Component guide](docs/element.md)

Save `chartur.js` beside your HTML and paste this snippet. The script includes the Blood WebAssembly renderer. Inline data works directly from disk, with no npm packages, separate Wasm file or network requests.

```html
<script defer src="./chartur.js"></script>

<chartur-chart inspect table type="line" x="month" y="orders"
               title="Monthly orders" theme="auto">
  <script type="text/csv">
month,orders
Jan,120
Feb,180
Mar,155
  </script>
</chartur-chart>
```

For a hosted CSV, replace the chart element with `<chartur-chart data="/sales.csv" type="line" x="month" y="orders"></chartur-chart>`. Load the script only once per page.

## One table, two trends

![Return rate against queue length at two shifts. The morning trend is steeper. Circle area represents visitors.](docs/queues.svg)

[Data](examples/grammar/queues.csv) · [Layer settings](examples/grammar/queues.json) · [Complete editable chart](examples/grammar/venues.json) · [SVG](docs/queues.svg)

One table contains interleaved morning and evening observations. The `facetBy` column splits rows before computing either regression. Both panels share the axes and marker area scale. A venue with 1,200 visitors has four times the circle area of one with 300.

```sh
build/chartur render examples/grammar/queues.csv --spec examples/grammar/queues.json -o queues.svg
build/chartur inspect examples/grammar/queues.csv --spec examples/grammar/queues.json
```

Try [One class, two exams](https://mikkelkrogsholm.github.io/chartur/Reversal.html). Add a fitted line, then split the same data by exam. Both groups slope upward even though the combined line slopes downward. Download any step as JSON and open it in Grammar. The [source CSV](examples/grammar/reversal.csv) is synthetic.

## Compose a chart

```blood
let data = chartur.parse_csv("Day,Orders\nMon,12\nTue,18\nWed,14\nThu,24", chartur.Spec {})
let result = chartur.plot(data)
    .title("Daily orders")
    .line("Orders")
    .point("Orders")
    .trend("Orders")
    .render()
```

The same layers can be declared in JSON.

```json
{
  "type": "layers",
  "title": "Daily orders",
  "categories": ["Mon","Tue","Wed","Thu"],
  "series": [{"name": "Orders", "values": [12,18,14,24]}],
  "layers": [
    {"mark": "line", "y": "Orders"},
    {"mark": "point", "y": "Orders"},
    {"mark": "line", "y": "Orders", "stat": "regression", "dashed": true}
  ]
}
```

| Part | Options |
| --- | --- |
| Marks in paint order | Line, point, bar, area, band and rule |
| Encodings | Category, numeric or calendar x, named y and y2, point area, fixed color and dash |
| [Statistics](docs/stats.md) | Identity, mean, median, trailing window, cumulative sum, change, least-squares fit |
| Value scales | Linear, logarithmic and signed square root |
| Small multiples | Up to twelve panels in one to four columns |
| Recipes | All ten classic types can form the base of a composition |

Open **Chartur.html** locally. Select **Grammar** to explore [nine layered examples](web/grammar-examples.json). Try **Calendar** and switch **X spacing** between **Categories** and **Calendar days** to see how time between lake visits changes the chart. Select **Edit as layers** on a Studio chart to copy its data and chart type to Grammar. A reference line becomes a rule. Notes, row highlights and compact mode stay in Studio. Switch back to Studio to recover the original. Export JSON to keep changes after closing the file.

Use the [layer schema](grammar.schema.json) for compositions and the [classic schema](chartur.schema.json) for simple charts. [Input guide](docs/grammar-input.md) · [Fluent builder](docs/builder.md) · [CLI cookbook](docs/cookbook.md)

## Classic charts

![Illustrative hourly cycle counts on a bridge. Weekdays lead at rush hour. Weekends lead around noon.](docs/bridge.svg)

[Editable example](examples/bridge.json) · [SVG](docs/bridge.svg) · [12 classic examples](web/examples.json)

The shaded area changes hands **between** observations. Chartur solves each crossing along the two straight segments. Remove a reading and the ribbon stops there. The engine never draws a line through a missing value.

## Try it locally

Download or copy **Chartur.html** and open it in a browser. The file contains the editor, gallery and compiled Blood engine. No server, account, CDN or network connection is required.

1. Pick a chart in **Examples**, or open a CSV, TSV or JSON file.
2. Edit the series in **Data**. Use **Design** to change the title, dimensions or theme. Pin a note to a data point with **Annotate**.
3. Check **Inspect** for hidden labels, gaps, file size and alternative dimensions. Try a suggested size and use Undo to return.
4. Export SVG, PNG, editable JSON or responsive HTML. The HTML includes three independent layouts and a keyboard-accessible data table. It needs no JavaScript and includes **all original observations**, even when a path was simplified.

## Run the CLI

The [Linux ARM64 archive](https://github.com/mikkelkrogsholm/chartur/releases/download/v0.8.1/chartur-0.8.1-linux-arm64.tar.gz) contains a single executable called `chartur`. Extract it and run `./chartur` from the extraction directory. To use the commands below, place the archive in the project root and extract it under `build`. On other platforms build from source with the toolchain below.

```sh
mkdir -p build
tar -xzf chartur-0.8.1-linux-arm64.tar.gz -C build
```

```sh
build/chartur render examples/bridge.json -o bridge.svg
build/chartur html examples/bridge.json -o bridge.html
build/chartur inspect examples/bridge.json
build/chartur fit examples/routes.json
printf 'Month,North,South\nJan,-4,6\nFeb,,3\nMar,9,8\n' |
  build/chartur render - --type bar --title 'Net change' -o change.svg
```

CSV defaults to the first column as categories and the rest as series. Use `--x` and `--y` to select columns. Empty numeric cells and JSON `null` are gaps. Zero is a measurement. JSON carries its own settings. The CLI writes diagnostics as JSON on stderr and exits with a nonzero status on invalid input.

## Pick an encoding

| Question | JSON type | Interpretation |
| --- | --- | --- |
| What changed over time? | `line`, `area` | Equally spaced rows. Area fills to zero. |
| Which of two series leads? | `difference` | Exactly two series with shaded intervals. |
| How did ranks change? | `slope` | Exactly two rows, one line per series. |
| How do categories compare? | `bar`, `horizontal` | Grouped columns or horizontal bars from zero. |
| What contributes to the total? | `stacked` | Positive and negative components accumulate separately. |
| How far apart are two readings? | `dumbbell` | Two series, a ring and a dot. Only complete pairs get a connector. |
| Where do observations fall? | `dot`, `scatter` | Categorical rows or numeric x coordinates shared across series. |

Themes are `paper`, `nordic`, `night`, `bold` and `ink`. The English and Danish locales change number formatting and generated captions. Headlines and data remain yours.

## Integrate

```blood
let chart = chartur.Chart {
    spec: chartur.Spec { kind: "bar", title: "Daily orders" },
    categories: ["Mon", "Tue", "Wed"],
    series: [chartur.Series { name: "Orders", values: [12.0, -3.0, 18.0] }]
}
let output = chartur.render(chart)
```

Check `output.error` before using `output.svg` and `output.report`. The [Blood guide](docs/blood.md) shows a complete build. The engine has no filesystem or network capabilities. Blood handles parsing, scales, geometry, annotation placement, SVG, inspection, the sizing plan and static HTML. JavaScript hosts WebAssembly, handles browser interactions and rasterizes PNG through the browser.

For agents, validate the [input](docs/schema.md), run `inspect`, and consult `fit` when labels are missing. [The planner](docs/layout.md) tries actual renderings without changing the type, observations or order. The [compact option](docs/compact.md) preserves local extrema, gaps and pinned points on dense lines and areas.

## Build and verify

Use Blood 0.0.30 (blood-lang), Node.js 24 and `wasm-ld`. The build script can also find the linker in a Rust toolchain. The renderer and Studio have no npm runtime dependencies.

Chartur uses [Struktur 0.9.0](https://github.com/mikkelkrogsholm/struktur/tree/v0.9.0) for XML validation and escaping, RGB validation and color contrast. Run `blood pkg fetch` once to cache the revisions of Struktur and its XML dependency pinned in [package.lock](package.lock). The native and Wasm builds then run offline with `--frozen`.

```sh
blood pkg fetch
./build.sh
npm install --no-save --package-lock=false playwright-core@1.62.0 ajv@8.17.1
node node_modules/playwright-core/cli.js install chromium firefox webkit
./verify.sh
```

See the [0.2 measurements](docs/verification-02.md), [classic test design](docs/benchmark.md) and [0.1 comparison with Observable Plot and Vega-Lite](docs/comparison.md). Browser font substitution can change text metrics. The renderer estimates glyph widths, and very dense charts may omit labels or shorten names. Inspect warnings before publishing. By default, categories follow row order even when labels look like dates. For irregular sampling, use [calendar dates](docs/grammar-input.md#calendar-dates) in layered charts or numeric coordinates in scatterplots.

Input limits are 4 MiB, 10,000 rows, eight series, up to eight layers or eight classic notes, and absolute values up to 10¹². Canvas dimensions range from 320 × 320 to 2400 × 1600. The browser host caps encoded output at 32 MiB. All gallery datasets are illustrative.


## Scope of 0.8

Coordinates are Cartesian. Within a panel, lines follow input order and categorical axes use local row positions. Use numeric x values or `dateX: true` to compare irregular sampling or different row sets. Shared values and scales do not reorder the data. A band requires a lower and upper series in the correct order. Log scales require positive values and do not support zero-based bars or areas. A horizontal recipe accepts point and rule overlays. The layer limit includes the base series of a recipe.

Custom layer colors are checked against the canvas background. Overlapping fills, marks and color-vision differences still need visual review. The inspector reports missing rows, compacted labels and other layout compromises. A successful render does not imply a statistically meaningful model.
