# Chartur rendering benchmarks

The corpus contains 128 distinct synthetic datasets. Each of the eight original chart types has 16 cases, evenly split between Danish and English. Every case runs at 360 × 420, 720 × 480 and 1200 × 660 CSS pixels, giving 384 render checks. All five themes appear in the corpus.

## Running the checks

Use Node.js with `playwright-core` and its matching Chromium installed. To set up the browser locally, use the following commands in the project directory if the dependencies are absent.

```sh
npm install --no-save --package-lock=false playwright-core@1.62.0
node node_modules/playwright-core/cli.js install chromium
```

Build Chartur so that `build/chartur.wasm` is available. The control checks run independently of the build.

```sh
node tests/bench-controls.cjs
node tests/bench.cjs
node tests/bench.cjs line-gaps-da
node tests/bench.cjs --stress
node tests/bench.cjs --annotations
node tests/bench.cjs --gallery
node tests/bench.cjs --dumbbell
node tests/bench.cjs --difference
node tests/bench-numbers.cjs
```

| Suite | Coverage | Report |
| --- | --- | --- |
| Standard | 128 datasets at three sizes | `build/benchmark.json` |
| Stress | 128 charts at 320 × 320 | `build/benchmark-stress.json` |
| Annotations | 13 datasets at three sizes | `build/benchmark-annotations.json` |
| Gallery | Each shipping example at original size and three additional sizes | `build/benchmark-gallery.json` |
| Dumbbell | Ten paired datasets at three sizes | `build/benchmark-dumbbell.json` |
| Difference | 15 paired datasets at three sizes | `build/benchmark-difference.json` |
| Numeric sweep | 504 ranges at 720 × 480 in Node.js | Console |

The six browser suites cover 674 charts in Chromium with the current 12 gallery examples. Pass a case ID after the optional suite flag to rerun one case, such as `node tests/bench.cjs --annotations line-gap`. Single-case reports use a `-case.json` suffix, preserving the full report. Each failure appears on stderr and makes the command exit with a nonzero status. Warnings are retained separately, including intentional label shortening.

## Corpus

The generator in [synthetic.cjs](../tests/cases/synthetic.cjs) uses fixed arithmetic and explicit nulls. Across the 128 datasets there are 3,834 cells, including 236 negative numbers, 63 zeros and 95 missing values. Inputs cover all-zero series, constant values, small decimals, large values, small changes around a large offset, irregular scatter coordinates, positive and negative stacks, isolated observations, multi-series gaps, long text and XML punctuation. Dense cases reach 241 rows and wide cases reach eight series.

The [stress suite](../tests/cases/stress.cjs) covers eight concurrent series, long headings, units and legend names, single observations, Unicode combining marks, whitespace, narrow ranges near 10¹² and values around 10⁻¹⁴.

The [annotations suite](../tests/cases/annotations.cjs) requests 81 notes, including three pointing to missing data. Each chart has both axis titles and a reference line. The inspector compares the pin center with the intended mark, including the end of the selected segment in positive and negative stacks. It checks the leader endpoints and tests leaders for intersections with text. It checks that opaque callout backgrounds do not obscure bars, dot and pin disks, connectors or line centers. Omitted labels require explicit warnings. The report lists requested and placed totals, so omissions remain visible even when the suite passes.

The [gallery suite](../tests/cases/gallery.cjs) reads [the app’s examples](../web/examples.json) directly. It renders each example as shipped before repeating at the standard sizes. All gallery titles and subtitles must fit without shortening.

The [dumbbell suite](../tests/cases/dumbbell.cjs) checks each endpoint, both directions, ties, negative values and incomplete pairs. Each complete pair requires a horizontal connector, and any missing value must break it. Half-pairs still need the remaining dot. The inspector compares the first and last points of each connector path to the projected data values and checks contrast using the outline for hollow dots.

The [difference suite](../tests/cases/difference.cjs) covers both crossing directions, ties, gaps, negative values and changes of sign. It integrates the gap between each pair of straight segments, splitting at crossings. It compares the result for each leading series with polygon areas computed by the shoelace formula. Vertical slices check the positions of both boundaries. Each crossing must appear as a shared vertex. Stroke contrast is checked against both the canvas and the composited region fill.

The [numeric sweep](../tests/bench-numbers.cjs) combines 14 powers of ten, four scale factors and nine relative gaps. It checks finite output, domain coverage, distinguishable labels, increasing ticks and at least one pixel of variation. This suite inspects generated strings and numeric reports without opening Chromium.

## Additional browser coverage

Install the matching Firefox and WebKit builds. The HTML checks also need the native executable at `build/chartur`.

```sh
node node_modules/playwright-core/cli.js install firefox webkit
node tests/bench-text.cjs
node tests/page.cjs
```

[Text checks](../tests/bench-text.cjs) repeat the six suites in Firefox and WebKit for XML, text overlap, overflow and contrast. Chromium handles detailed mark geometry and accessibility tree checks.

[Responsive page checks](../tests/page.cjs) compare native and WebAssembly HTML byte for byte for every gallery example and two fixtures with decimals, nulls and escaped strings. In Chromium, Firefox and WebKit, they open each page offline with scripts disabled, test nine viewport settings around both CSS breakpoints, verify exactly one correctly sized chart is visible, and open and close the data table by keyboard. Every table heading and cell is compared with the source data.

## Measurements and checks

- Each input is rendered twice using two WebAssembly instances. The SVG strings and serialized reports must match exactly. The report must agree with the input dimensions, data counts and UTF-8 output length.
- Chromium parses each stand-alone SVG as XML before mounting it. Checks cover the root namespace, image role, title, description, unique IDs and ARIA references. Chromium's accessibility tree must expose the title and description.
- Every nonempty SVG text element is measured after font loading. Any positive intersection area between two text rectangles or overflow beyond the chart rectangle counts as an error. This checks text against text and edges. It does not evaluate text against chart marks or the editorial usefulness of abbreviated labels.
- Contrast checks use computed colors and SVG opacity composited against the chart background. They require a luminance contrast ratio of at least 4.5 for all text and 3 for bars, dots, connectors and line strokes. Area charts use their boundary strokes. These tests exclude translucent area shading, decorative rules, overlaid colors and anti-aliased edge pixels.
- The geometry checks use the reported plot rectangle and domain to project original input values independently in JavaScript. They check domain coverage, tick values decoded from visible text, tick placement, baseline and extent of each bar, diverging stack totals, dot and scatter positions, every line command, category positions, grid lines and each closed area. Auto-scaled charts must preserve at least one pixel of variation when values differ. Gaps must break paths and isolated data must have a marker. The tolerance is 0.03 CSS pixels for coordinates rounded to hundredths and 2 pixels for the vertical centering of tick text.
- The control test checks the inspector against one hand-written SVG and ten deliberate faults, including malformed XML, colliding labels, a shifted point and a path bridging a gap.

Timing covers the synchronous engine call with a prepared JSON string, once per chart on the first engine. It includes WebAssembly instantiation for that request and excludes initial module compilation, the repeat render and browser validation. Percentiles use nearest ranks. The first call is included, so results can change with machine load and engine warm-up. Byte sizes refer to uncompressed UTF-8 SVG.
