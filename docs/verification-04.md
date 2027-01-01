# Chartur 0.4 verification

[Explore the label demo](https://mikkelkrogsholm.github.io/chartur/#fit) · [Fit API](layout.md)

Measurements on Linux ARM64 using Blood 0.0.30. The starting engine was 0.3.1. All inputs are synthetic.

| Check | 0.3.1 | 0.4.0 |
| --- | ---: | ---: |
| Full names on routes at 360 × 420 | 2 / 6 | 6 / 6 |
| Plot width on routes | 198.5 px | 172 px |
| SVG size on routes | 5,421 bytes | 5,455 bytes |
| Full coverage after fitting | 447 / 500 | 491 / 500 |
| Missing reference labels on 1,499 additional renders | 594 | 3 |

The plot gives up horizontal space to make room for text. At the requested sizes, ten of the 500 fixtures gained 115 complete category names in total. None lost a complete name. On the 46 charts with changed size or coverage metrics, total SVG size rose from 562,129 to 574,717 bytes.

The first fit change reached 480 complete plans by using vertical text on tall plots and testing extra aspect ratios for annotated charts. A reference key and alternate bar label positions brought the count to 491. All 447 originally complete plans still reached full coverage. Chromium, Firefox and WebKit checked the recommended render for all 86 changed plans without reporting text overlaps or overflow.

## Limits

The planner can recommend a wider canvas. Scroll it at actual size when embedding it on a phone. Full coverage describes the renderer’s measured fields. Nine fixtures still have at least one omission. Text measurements vary with installed fonts.

The additional panel reuses the 500 datasets at three widths with different titles, heights and reference labels. Both engines rejected one of those 1,500 layouts for insufficient space. All other renders passed the Chromium geometry check.

## Reproduce

Install the tools in the [build guide](../README.md) and run the following commands.

~~~sh
./verify.sh
build/chartur fit examples/routes.json
node tests/fit-extra.cjs /path/to/previous/chartur.wasm
~~~

The verification script runs the 500-plan check, the additional 1,500 requests, 674 classic charts, 3,018 layered renders, native and WebAssembly comparisons, and browser tests for the editors and embeds. The optional previous engine argument measures the additional panel with the same inputs.
