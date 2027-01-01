# Chartur 0.1.0 verification

Local snapshot on Linux ARM64 with Blood 0.0.28, Node.js v24.18.0 and Chromium 151.0.7922.34. Data is synthetic. The test corpus includes diagnostic cases designed to trigger warnings.

## Static SVG

| Suite | Charts | Failed | With warnings | Text boxes | Median bytes | p95 bytes | Median ms | p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Standard | 384 | 0 | 98 | 6844 | 5011 | 10168 | 0.385 | 0.815 |
| Stress | 128 | 0 | 57 | 1645 | 3142 | 10019 | 0.394 | 0.839 |
| Annotations | 39 | 0 | 5 | 688 | 4934 | 7884 | 0.533 | 2.079 |
| Dumbbell | 30 | 0 | 9 | 408 | 4008 | 5800 | 0.426 | 2.638 |
| Difference | 45 | 0 | 6 | 634 | 4737 | 7655 | 0.440 | 0.586 |
| Gallery | 48 | 0 | 5 | 1049 | 7358 | 11169 | 0.479 | 0.987 |

The six suites measured 11,268 text boxes in 674 charts. Chromium checked rendered geometry, text bounds, accessible names and descriptions. The lowest measured contrast was 4.51 to 1 for text and 3.25 to 1 for measured marks. Additional text and contrast runs covered the same charts in Firefox and WebKit. See [method and exclusions](benchmark.md).

SVG bytes are uncompressed. Times measure one WebAssembly call with prepared input and a fresh instance of the compiled module. They exclude browser painting and initial module compilation. Host load affects these measurements.

Warnings can reflect missing observations, shortened or skipped labels, omitted callouts or very thin bars. The annotation suite placed 74 of 81 requests. Three targeted missing observations. Four others could not fit without interference. Every omitted note has a warning. The gallery placed all 16 requested notes across its tested dimensions.

## Layout search

The [planner](layout.md) improved 300 original layouts and recovered 1 input that had insufficient plot space. It achieved full coverage on 447 of 500 generated inputs. The other 53 retained at least one label or annotation limitation. Original and recommended layouts produced 0 detected errors.

## Integration checks

- Native Blood and WebAssembly produced byte-identical SVG for the 12 gallery examples and ten CSV chart types.
- Fourteen script-free HTML documents matched across the two engines. Three browsers checked nine viewport sizes per document and every table cell.
- The numeric sweep tested 504 combinations of magnitude and separation. Negative controls deliberately injected faults into the browser checks.
- [Dense series](compact.md) covers the 10,000-row fixture. [Cross-library comparison](comparison.md) uses a separate 48-dataset experiment with a different browser build.

Run `./verify.sh` after installing the [test prerequisites](../README.md#build-and-verify). The separate comparison requires the packages in its own instructions. Machine-readable reports are written under `build/`.
