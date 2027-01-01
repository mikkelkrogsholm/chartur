# Chartur

**Editorial charts from Blood.** A native library, a command line tool and an offline editor share one renderer. Give it data and a headline. Get a vector graphic and a report that tells you what fit.

[Open Studio](Chartur.html) · [Blood API](docs/blood.md) · [Web API](docs/web.md) · [CLI cookbook](docs/cookbook.md) · [JSON Schema](chartur.schema.json) · [Measurements](docs/results.md)

![Illustrative hourly cycle counts on a bridge. Weekdays lead at rush hour. Weekends lead around noon.](docs/bridge.svg)

[Editable example](examples/bridge.json) · [SVG](docs/bridge.svg) · [All 12 examples](web/examples.json)

The shaded area changes hands **between** observations. Chartur solves each crossing along the two straight segments. Remove a reading and the ribbon stops there. The engine never draws a line through a missing value.

## Try it locally

Download or copy **Chartur.html** and open it in a browser. The file contains the editor, gallery and compiled Blood engine. No server, account, CDN or network connection is required.

1. Pick a chart in **Examples**, or open a CSV, TSV or JSON file.
2. Edit the series in **Data**. Use **Design** to change the title, dimensions or theme. Pin a note to a data point with **Annotate**.
3. Check **Inspect** for hidden labels, gaps, file size and alternative dimensions. Try a suggested size and use Undo to return.
4. Export SVG, PNG, editable JSON or responsive HTML. The HTML includes three independent layouts and a keyboard-accessible data table. It needs no JavaScript and includes **all original observations**, even when a path was simplified.

## Run the CLI

The local Linux ARM64 distribution includes `build/chartur`. Build from source on other platforms with the toolchain below.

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

Use Blood 0.0.28 (blood-lang), Node.js 24 and `wasm-ld`. The build script can also find the linker in a Rust toolchain. The renderer and Studio have no npm runtime dependencies.

```sh
./build.sh
npm install --no-save --package-lock=false playwright-core@1.62.0 ajv@8.17.1
node node_modules/playwright-core/cli.js install chromium firefox webkit
./verify.sh
```

See the [test design](docs/benchmark.md) and [controlled comparison with Observable Plot and Vega-Lite](docs/comparison.md). Browser font substitution can change text metrics. The renderer estimates glyph widths, and very dense charts may omit labels or shorten names. Inspect warnings before publishing. Line categories use row order even when labels look like dates. Use scatter for irregular numeric spacing.

Input limits are 4 MiB, 10,000 rows, eight series, eight notes and absolute values up to 10¹². Canvas dimensions range from 320 × 320 to 2400 × 1600. The browser host caps encoded output at 32 MiB. All gallery datasets are illustrative.
