# Static SVG comparison

Chartur, Observable Plot and Vega-Lite were each given the same 48 synthetic datasets at three sizes. The main trade-off was the number of category names visible in the available space. Chartur skipped or abbreviated more names. On the 241-category line chart, it showed 10, 17 and 19 full labels as width increased. Plot and Vega-Lite included all 241 names at every size, with overlapping text rectangles in all three cases.

## Default output

Each row summarizes 144 charts. All 432 SVGs matched the requested outer dimensions. Sizes are uncompressed bytes. Timing is in milliseconds per fresh SVG with libraries already loaded.

| Library | Median bytes | p95 bytes | Median ms | p95 ms | Charts with overlap | Charts with overflow |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Chartur 0.1.0 | 5,336 | 11,329 | 0.260 | 0.315 | 0 | 0 |
| Observable Plot 0.6.17 | 4,602 | 8,790 | 0.655 | 1.035 | 91 | 29 |
| Vega-Lite 6.4.1 | 13,552 | 32,530 | 3.285 | 5.345 | 3 | 0 |

Axis titles account for much of the difference in overlap counts. In a second run with inferred x and y titles disabled, Plot had 12 charts with overlaps and 29 with overflow. Vega-Lite still had three charts with overlaps and none with overflow. Chartur does not supply axis titles by default. Some of Plot's flagged pairs were a field name and the central tick label. Their text boxes shared space even where the visible letters could be distinct.

| Library | All visible text elements | Full category labels out of 1,341 | Full labels avoiding overlap and overflow |
| --- | ---: | ---: | ---: |
| Chartur | 2,341 | 646 | 646 |
| Observable Plot | 3,946 | 1,341 | 498 |
| Vega-Lite | 4,670 | 1,341 | 618 |

A single 241-category case accounts for 723 of the 1,341 possible labels across the three widths. Excluding that case, Chartur retained 600 of 618 full names. All 18 missing or abbreviated names occurred at 360 px. The two stacked charts with twelve towns retained eight and ten full names respectively. The other twelve names came from two charts with long district names. For these compact layouts, the next useful test is whether wrapping or a different orientation can retain the names without shrinking the plot too far.

This snapshot used Blood 0.0.28, Node.js 24.18.0, Playwright Core 1.58.2 and Chromium 145.0.7632.0 on Linux ARM64. Plot used D3 7.9.0. Vega-Lite used Vega 6.2.0. Both runs used the same Chartur WebAssembly module with SHA-256 `199a09d1b65fb775db274941f576d23d5be7788433567214e6fc9c38630c8e17`. The host was shared and busy. Timings vary with load, and installed fonts affect the text checks. These figures describe this batch and these configurations only.

## What ran

The [synthetic generator](../tests/cases/synthetic.cjs) provides 16 datasets each for line charts, stacked vertical bars and scatterplots. Each dataset runs at 360 × 420, 720 × 480 and 1200 × 660 CSS pixels. That gives 48 distinct inputs and 144 charts per library. The comparison covers three of Chartur’s ten chart types. Each has a direct equivalent in both other libraries. The results apply only to these three types.

The [adapters](../tests/compare-browser.cjs) pass the same categories, series, numbers, gaps and scatter coordinates. They preserve category order and encode series using color. Vega-Lite uses `autosize: fit` with padding included so the outer dimensions match. Plot uses a point scale for line categories and a band scale for stacks. All three choose their own tick labels, margins, fonts, series keys and colors. Each receives data and dimensions only. This omits the generator’s editorial text, theme, number formatting and other optional settings.

These defaults produce different amounts of content. Chartur can label a series directly and shorten or skip category names. Plot supplies field names as axis titles and has no visible color legend in this configuration. Vega-Lite can rotate tick labels and includes a legend. The adapters make no attempt to match every mark or number format. A larger SVG can carry additional labels, metadata or styling.

## How to read the measurements

- **Timing.** The [runner](../tests/compare.cjs) loads each library once in a local, isolated Chromium page. Each case gets two warm-up calls and seven timed calls per library, rotating the order. The table uses nearest-rank percentiles across 144 per-case medians. A call starts with an in-memory library-specific input and ends with a complete SVG string. It includes the Chartur host's JSON encoding, new WebAssembly instance and report decoding, Plot's DOM construction and XML serialization, or Vega-Lite compilation, Vega view creation, SVG export and cleanup. It excludes package loading, WebAssembly compilation, input reshaping, browser painting and the layout checks below. It does not measure reuse of a compiled Vega view or interactive updates.
- **Size.** UTF-8 bytes of the final SVG string before compression, excluding library code, host pages and Chartur’s separate report.
- **Text.** Chromium parses and mounts the last SVG from each case. After fonts load, the test reads visible, nonempty SVG text rectangles. A pair counts if its rectangles intersect by more than 0.5 CSS pixels in both dimensions. Overflow requires a rectangle extending more than 0.5 pixels beyond the SVG. Counts in the table are charts with at least one such event. Rectangles can overlap even when the ink does not, especially with rotated text. The check cannot detect labels obscuring marks.
- **Category coverage.** For line and stacked charts, each category counts once per size if an x-axis tick contains the full original text. The stricter count also requires that tick to avoid both overlap and overflow. Abbreviations lose credit even if understandable. Scatterplots use a numeric x-axis and are excluded from this count. These checks do not assess data accuracy, accessibility, aesthetics or readability as a whole.

## Reproduce

Run from the project root with Blood 0.0.28, Node.js and npm. The benchmark packages stay in a temporary directory. Chromium installation can be skipped if Playwright's matching browser is already cached.

```sh
./wasm.sh
export CHARTUR_COMPARE_ROOT="$(mktemp -d)"
npm install --prefix "$CHARTUR_COMPARE_ROOT" --ignore-scripts --no-audit --no-fund --save-exact \
  @observablehq/plot@0.6.17 d3@7.9.0 vega-lite@6.4.1 vega@6.2.0 playwright-core@1.58.2
node "$CHARTUR_COMPARE_ROOT/node_modules/playwright-core/cli.js" install chromium
node tests/compare.cjs
node tests/compare.cjs --no-axis-titles
```

The two local reports in `build/comparison.json` and `build/comparison-no-axis-titles.json` record versions, input hashes, actual dimensions, all seven timings, per-case text measurements, example flagged labels and summaries by size and type. Browser requests are intercepted locally. No dataset downloads are needed.
