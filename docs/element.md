# Chartur in one file

[Download chartur.js](https://mikkelkrogsholm.github.io/chartur/chartur.js) · [Try two charts](https://mikkelkrogsholm.github.io/chartur/quickstart.html) · [Download the starter ZIP](https://github.com/mikkelkrogsholm/chartur/releases/download/v0.8.1/Chartur-Embed.zip)

Put `chartur.js` beside your HTML. Load it once per page. The classic script registers the `chartur-chart` custom element and includes the Blood WebAssembly engine. The JavaScript wrapper handles browser events, fetching and responsive layout. No build step or external runtime dependencies are required.

## Work offline

Save this as `index.html`. Open the file directly in a modern browser with WebAssembly enabled.

```html
<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Orders</title>
<script defer src="./chartur.js"></script>
<chartur-chart inspect table type="line" title="Monthly orders" theme="auto" x="month" y="orders">
  <script type="text/csv">
month,orders
Jan,120
Feb,180
Mar,155
  </script>
</chartur-chart>
</html>
```

Use one child script of type `text/csv` or `application/json` per chart. JSON accepts a complete [chart specification](../examples/grammar/venues.json), including layers and facets. To add content dynamically, set the child script's `textContent`. When generating HTML on the server, escape literal less-than signs in embedded JSON as `\u003c` so text cannot close a script tag.

## Explore a reading

Add the boolean `inspect` attribute to explore the chart with a mouse, touch or keyboard. It works independently of `table`. In the [offline starter](../site/quickstart.html), point at Wednesday in the second chart to compare 60 visits with the fitted trend.

- Point at a mark or tap the plot. A guide selects the category, date or numeric X position. The callout identifies the source row and panel, with missing values and calculated columns shown just as in the data table.
- Tab to the chart to focus the row slider. Right or Down moves to the next source row. Left or Up moves back. Home and End jump to the first and last rows. Page Up and Page Down scroll a long callout.
- Press Escape or tap outside to dismiss the values. Each chart has one keyboard stop for inspection. The table controls keep their own stops.

Keyboard navigation reaches every input row, including coincident points, gaps and rows omitted from compact line paths. For grouped and stacked bars the callout covers the whole category. Reference lines have no observation of their own. Use `::part(callout)` for styling. Remove both `inspect` and `link` to disable the control. The guide and callout stay out of `toSVG()`.

## Compare readings

```html
<chartur-chart link="weekly" data="visits.csv" x="Day" y="Visits"></chartur-chart>
<chartur-chart link="weekly" data="orders.csv" x="Day" y="Orders"></chartur-chart>
```

A nonempty `link` enables inspection. Use the same name on charts in one document. Point at Wednesday or reach it with the arrow keys to see both readings, even if the rows are ordered differently. Escape clears the group. Keep `inspect` when removing `link` to continue exploring a chart independently.

The x value and axis type must match exactly. Facets must also have the same name. Missing or duplicate keys leave the other chart clear. See [matching rules and module usage](web.md#compare-charts-at-the-same-x).

## Read the values

Add the boolean `table` attribute to place a **View data** disclosure below the SVG. Press Enter or Space on the disclosure, then Tab to the scrollable region. Arrow keys move through wide or long tables. The chart title identifies the table, and every row and column has a header. With `locale="da"`, the control reads **Vis data** and missing cells read **Mangler**.

The table preserves input order, including interleaved facets, ISO dates and numeric X coordinates. For a layered chart it shows source values alongside the statistics used by the marks. A rolling mean stays missing until the window is complete. Give the layer a descriptive `label` to name its column.

Use `::part(summary)` and `::part(table)` to style the disclosure and table. Remove the attribute to turn it off. As with other boolean HTML attributes, `table="false"` still turns it on. The table stays out of `toSVG()`. A failed data update removes both inspection and the table until a successful update, while the component identifies the last good drawing.

## Load a file or endpoint

Serve the page over HTTP or HTTPS. The server must allow the browser to read the response, including CORS for cross-origin data. The script also works with `type="module"` over HTTP. With the script loaded, add as many elements as needed.

```html
<chartur-chart data="/sales.csv" type="line" x="month"
               y="revenue" theme="editorial"></chartur-chart>

<chartur-chart data="/charts/venues.json"></chartur-chart>
```

A URL ending in `.json` selects a complete chart specification. Other URLs default to CSV. Set `format="json"` or `format="csv"` to override detection. The engine allows 4 MiB of combined chart input. The component requests the supplied URL on initial load and when the URL changes. There is no background polling.

## Customize

- CSV accepts `x` and comma-separated `y` header names. Use `spec` for JSON-encoded CSV options, including [layers](grammar-input.md). Direct attributes take precedence.
- Both input formats support `type`, `title`, `subtitle`, `source`, `height`, `unit`, `scale`, `locale` and `theme`. The `facet-by` attribute selects a CSV column for panels. For complete JSON charts, keep the full input valid before overriding options.
- Choose `paper`, `night`, `nordic`, `ink` or `bold`. The component maps `editorial` to `paper`. With `theme="auto"` it follows the system light or dark setting.
- Set width on the container with CSS. The chart responds to its available width. Allow more height for many panels. Use `::part(chart)` and `::part(status)` to style the containers.

## Update and export

```js
await customElements.whenDefined('chartur-chart')
const chart = document.querySelector('chartur-chart')
chart.addEventListener('chartur-ready', event => console.log(event.detail))
chart.addEventListener('chartur-error', event => console.error(event.detail))
chart.setAttribute('theme', 'night')
```

Read `chart.report` for the latest successful render, `chart.error` for loading and input errors and `chart.toSVG()` for a standalone SVG string after rendering. Call `chart.refresh()` to request the current URL again under normal HTTP caching rules. Changing display attributes reuses loaded data. Failed updates keep the previous chart visible with a message. Removing the element aborts pending requests and disconnects its observers.

For direct programmatic rendering, use the [ES module](web.md). Sites with restrictive Content Security Policies must permit the script, WebAssembly compilation and any data sources they choose to use.

## Verification

Run `./build.sh`, `node tests/element.cjs`, `node tests/table.cjs`, `node tests/inspect.cjs` and `node tests/link.cjs` with the [browser test prerequisites](../README.md#build-and-verify). The browser tests exercise the offline starter, remote CSV and JSON, theme changes, resizing, removal and reconnection, refresh, failed requests and responses arriving out of order.

Calculated cells show ≈ when the displayed value is rounded for readability. The full value is available in the cell title and its numeric `data-value` attribute. Input values keep their precision.
