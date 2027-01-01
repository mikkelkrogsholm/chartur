# Chartur for the web

For plain HTML, see the [one-file web component](element.md). Use this ES module for the programmatic API.

[Download chartur.mjs](https://github.com/mikkelkrogsholm/chartur/releases/download/v0.6.0/chartur.mjs) or copy `build/chartur.mjs` into your site. This ES module contains the same Blood WebAssembly engine as Chartur Studio. It makes no network requests and needs no package dependencies or separate Wasm file.

From a source checkout, run `./build.sh` to compile the engine. To bundle an existing `build/chartur.wasm`, run `node build-module.cjs`. Serve the module with a JavaScript MIME type such as `text/javascript`. Use a local HTTP server during development. For a file you can open directly from disk, use [Chartur Studio](../Chartur.html) or save the output of `html()`.

## Embed a chart

Save this example as `index.html` beside `chartur.mjs`. The container sets the available width. Chartur measures its content box, draws the chart and watches for size changes.

```html
<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Bridge crossings</title>
<div id="bridge" style="max-width: 960px">Bridge crossings by hour</div>
<p id="status" role="status"></p>
<script type="module">
  import { mount } from './chartur.mjs'

  const host = document.querySelector('#bridge')
  const status = document.querySelector('#status')
  const csv = 'Hour,Weekdays,Weekends\n08,882,128\n12,315,456\n16,934,423'
  const spec = {
    type: 'difference', title: 'Bridge crossings by hour',
    source: 'Illustrative data', height: 440
  }
  const showError = error => { status.textContent = error.message }

  try {
    const chart = mount(host, spec, { csv, table: true, onError: showError })
    console.log(chart.report)
  } catch (error) {
    showError(error)
  }
</script>
</html>
```

A strict content security policy must allow WebAssembly compilation, typically through `'wasm-unsafe-eval'` in `script-src`. If your site restricts inline scripts, put the example script in a separate module allowed by your policy.

## Update or remove a chart

Keep the handle returned by `mount(element, spec, options)` for the lifetime of the chart. The element should be a dedicated HTML container. A successful mount replaces its children. Mounting a second chart in the same container releases the first.

```js
const chart = mount(host, spec, { csv, table: true })
chart.update({ ...spec, theme: 'night' }, csv)
console.log(chart.report.width, chart.report.warnings)

// Call this when disposing of the view.
chart.destroy()
```

| Member | Behaviour |
| --- | --- |
| `options.csv` | Optional CSV, TSV or semicolon-separated text. Defaults to an empty string. |
| `options.responsive` | Defaults to `true`. Pass `false` for the chart’s specified width and height without automatic resizing. |
| `options.table` | Defaults to `false`. Pass `true` for a native **View data** disclosure beneath the SVG. |
| `options.onError` | Optional function called with the error from a background resize. |
| `chart.update(nextSpec, nextCsv = '')` | Replace the whole input, redraw immediately and return the new report. Pass the CSV again when updating CSV-backed charts. |
| `chart.resize()` | Remeasure immediately and return the current report. Use this after a layout change in browsers without ResizeObserver. |
| `chart.report` | Last successful render report. Treat it as read-only. |
| `chart.error` | Most recent background resize error, or `null` after a successful draw or resize. |
| `chart.destroy()` | Disconnect observers, cancel pending work and remove the owned SVG and optional table. Safe to repeat. Further updates require a new mount. |

Responsive mode uses the container width rounded to the nearest pixel and bounded to 320–2400 pixels. A hidden container starts with the specified width until measurable. The height setting determines the SVG layout height. CSS scales the whole drawing proportionally to fit the host. A ResizeObserver schedules updates on animation frames. Removing a connected observed host from the document or replacing its SVG releases the observers automatically.

The module snapshots inputs when mounting or updating. Mutating the original object later has no effect. Synchronous failures throw and leave the previous chart or fallback text intact. If a smaller layout cannot fit, the last good drawing remains visible. The observer retries as the host changes size.

## Inspect the data

Use `mount(host, spec, { table: true })` for an expandable table with a caption and row and column headers. Focus **View data** and press Enter or Space. Tab into the table to scroll with the arrow keys. The table has its own scroll region, so the page can stay narrow. Resizing redraws only the SVG and preserves the open table, its focus and scroll position.

The Blood renderer uses the same table writer as the standalone HTML export. It keeps selected CSV columns, input row order, facet labels, dates, numeric X coordinates, units and localized missing values. Embedded tables also include derived columns for [statistical layers](stats.md). Calculations stay within each facet. Matching line and point layers with the same label share a column. Use a descriptive layer label to name a statistic.

A successful `chart.update()` replaces both views. If the input fails, the previous drawing remains and the table is removed until a successful update. Catch the error and tell readers when the drawing is out of date. The option leaves the SVG and render report unchanged.

## Render without a DOM

The same module works in a modern Node.js runtime. These functions are synchronous. Each accepts a [chart object or its JSON string](schema.md). For tabular text, pass only the chart settings as the first argument and the table as the second.

```js
import { writeFileSync } from 'node:fs'
import { render, fit, html } from './build/chartur.mjs'

const spec = { title: 'Library visits', source: 'Illustrative data', width: 360 }
const csv = 'Month,Visits\nJan,120\nFeb,94\nMar,141'
const { svg, report } = render(spec, csv)
console.log(report.coverage, report.warnings)
console.log(fit(spec, csv).recommended)
writeFileSync('visits.svg', svg)
writeFileSync('visits.html', html(spec, csv))
```

- `render(spec, csv = '')` returns `{ svg, report }`. The report includes dimensions, counts, axis ranges, label coverage and warnings. For CSV it also includes the selected data in `report.data`.
- `fit(spec, csv = '')` returns `{ recommended, fullCoverage, candidates }`. Inspect the proposed width and height before applying them. The original chart stays unchanged.
- `html(spec, csv = '')` returns a complete standalone HTML string with three responsive SVG layouts and an accessible data table. The exported page runs without JavaScript.

Use the original JSON string when checking duplicate fields or exact numeric literals. Passing an already parsed JavaScript object can lose that information.

## Verify the module

Run `node tests/module.cjs --node` to compare exports against the Wasm engine without browser dependencies. With Playwright Core and its browsers installed, run `node tests/module.cjs` and `node tests/table.cjs` to check imports, updates, resize recovery, escaped text and cleanup in Chromium, Firefox and WebKit. Append one or more browser names to select a subset.

Calculated cells show ≈ when the displayed value is rounded for readability. The full value is available in the cell title and its numeric `data-value` attribute. Input values keep their precision.
