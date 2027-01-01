# Chartur 0.2.0 verification

Local run on Linux ARM64 using Blood 0.0.28, Node 24.18.0, Chromium 151, Firefox 153 and WebKit 26.5. The renderer is written in Blood. JavaScript hosts WebAssembly, drives the editors and runs the browser tests.

## Results

| Test | Observed result |
| --- | --- |
| Blood | 59 library and CLI tests passed, zero lint findings |
| External Blood client | 5 tests passed, including identical SVG from the README builder and JSON |
| Layer compositions | 3,018 renders, 7,542 panels, 210,018 layer values, zero failures |
| Classic recipes used in layers | 78 renders, 114 panels, zero failures |
| Previous engine | All 674 SVG strings and parsed reports identical to 0.1.0 at e20300b |
| Classic browser checks | 674 in Chromium, plus text checks on all 674 in Firefox and WebKit |
| Adaptive layout | 500 cases, 447 full fits, zero test errors |
| Responsive HTML | 22 native and WebAssembly pairs identical, 594 browser layout checks |
| Offline tools | Both editors, embedded handoff and web module passed in all three browser engines |
| [One class, two exams](../Reversal.html) | Three stages at three widths with native and WebAssembly parity, plus keyboard and export checks in three browser engines |

## How to read the numbers

The [composition test](../tests/grammar.cjs) renders 1,000 seeded inputs and six direct layer examples at 360, 720 and 1,200 pixels wide. It checks deterministic SVG, compares native output and inspection reports to WebAssembly, validates geometry against expected values and measures text in Chromium. The other two gallery examples use recipes and are covered by the [recipe test](../tests/recipes.cjs). Heights increase where needed to fit the panels.

A total of 2,746 layered charts produced warnings. There were 2,706 charts with missing observations and 977 with a reduced number of x labels. Some had both. Missing observations are deliberately included in the test inputs. A successful test allows an explicitly reported compromise. Check the inspector when using real data.

A separate capacity run uses 10,000 rows, eight series, eight layers and twelve panels. It yielded 67,957 layer values in a 999,303-byte SVG. A single successful capacity case does not establish a performance guarantee. Timing fields in the accompanying JSON cover calls to the WebAssembly host in Node. Browser layout, native process startup and disk output are excluded.

The [HTML check](../tests/page.cjs) compares headers and table values with the source, including units on measured values and plain counts on marker sizes. Each page is tested with JavaScript disabled at eight viewport widths and once more at 320 pixels with the data table open. The layout and keyboard checks complement visual review. They do not measure screen reader comprehension or prove that every dataset makes a readable chart.

## Reproduce

Follow the [build instructions](../README.md#build-and-verify). To include the comparison, set `CHARTUR_PREVIOUS_WASM` to an absolute path to the saved 0.1.0 renderer before running `./verify.sh`. Without it the other checks still run.

```sh
# In the extracted Linux ARM64 archive
CHARTUR_PREVIOUS_WASM="$PWD/build/reference/chartur-0.1.0.wasm" ./verify.sh

# To run individual checks
node tests/grammar.cjs --quick
node tests/grammar.cjs --seed 42
node tests/grammar.cjs
node tests/grammar.cjs --capacity
node tests/recipes.cjs
node tests/reversal.cjs
```

See `build/grammar-benchmark.json`, `build/grammar-capacity.json`, `build/recipes.json`, `build/benchmark*.json` and `build/fit.json` in the local archive. The [earlier comparison](comparison.md) covers 0.1.0. These measurements do not rank 0.2 against other libraries.
