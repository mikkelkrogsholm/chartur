# Compose charts in Blood

`chartur.plot` turns a [Chart](blood.md) into a fluent, typed builder. Each call adds a layer or sets an option. A single render resolves all the layer bindings, computes statistics inside each panel and lays out shared axes.

## Compare two regions

This example uses six illustrative monthly readings. Each panel draws its observations, markers and a dashed line at its own mean. The two panels share a value scale.

```blood
let source = chartur.parse_csv("Month,Revenue\nJan,16\nFeb,22\nMar,24\nJan,11\nFeb,19\nMar,15", chartur.Spec {})
let p = chartur.plot(source)
    .title("Revenue by region")
    .theme("nordic")
    .line("Revenue")
    .point("Revenue")
    .layer(chartur.Layer {mark:"line", y:"Revenue", stat:"mean", dashed:true})
    .facet(["East","East","East","West","West","West"])
    .columns(2)
let result = p.render()
```

Check `result.error.is_empty()` before using `result.svg` and `result.report`. Invalid inputs, unknown series and incompatible layers follow the [same validation rules](grammar-input.md) as JSON. The [builder tests](../builder_tests.blood) compare this example with its JSON equivalent, including its SVG, inspection report, sizing plan and HTML.

## Make a chart your own

| Method | Effect |
| --- | --- |
| `.line("Y")`, `.point("Y")`, `.area("Y")`, `.bar("Y")` | Add a mark bound to the named series. |
| `.band("Low", "High")` | Shade the interval between two named series. |
| `.rule(5.0)` | Draw a constant reference value. |
| `.trend("Y")` | Draw a dashed [linear regression](stats.md) for each panel. |
| `.layer(chartur.Layer {mark:"line", y:"Y", stat:"rolling", window:3})` | Add a fully configured layer. Blood also accepts `.layer(mark:"line", y:"Y", stat:"rolling", window:3)`. |
| `.facet(names).columns(2)` | Supply one panel name per row and request up to two columns. |
| `.scale("sqrt")` | Select a shared value scale from `linear`, `sqrt` or `log`. |
| `.title("Orders").theme("paper")` | Set the title and theme. |
| `.recipe("stacked")` | Use a simple chart as the base, painted before the explicit layers. |

The builder takes ownership of the source chart. Each configuration call moves the same data forward. Pass `chartur.plot(source.clone())` to keep an independent copy of the input. The calls `p.render()`, `p.fit()` and `p.html()` borrow the plot and return `Output`, `Plan` and `Page`, respectively. Calling `p.build()` consumes the plot and returns a regular `Chart` for further editing. Check errors at render time.

## Add a rule to the bike counter

Create a fresh workspace using the [Blood example](blood.md). In its `main.blood`, replace `let output = chartur.render(bike_chart())` with this line.

```blood
let output = chartur.plot(bike_chart()).recipe("bar").rule(5.0).render()
```

Run the following commands in the example workspace.

```sh
blood build chartdemo.main -o chartdemo
./chartdemo > arrivals.svg
./chartdemo inspect > arrivals.json
```

The report contains the bar recipe and a rule overlay. The missing Wednesday reading still produces a gap.

`plot` selects the layer grammar and keeps any existing recipe and explicit layers. For a simple chart, choose its base explicitly with `.recipe(...)`. To retain its original chart type automatically, `chartur.compose(source, overlays)` builds a separate layered chart and keeps the original available.
