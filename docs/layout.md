# Inspect and fit

Run `build/chartur inspect examples/bridge.json` to see the decisions behind one SVG. The report includes dimensions, plot bounds, domains, numeric ticks, data counts, label coverage, warning strings and the final UTF-8 byte count. Coordinates are SVG units measured from the top left.

| Field | Meaning |
| --- | --- |
| `rows`, `series` | Input dimensions |
| `marks`, `missing` | Valid observations and missing cells. Their sum equals rows × series. |
| `vertices`, `omitted` | Observations retained and omitted by compact rendering. Their sum equals marks. |
| `annotationsPlaced` | Notes with visible anchors and labels |
| `coverage.totalCategories` | Category count, zero for scatter |
| `coverage.visibleCategories` | Printed category labels, including abbreviations |
| `coverage.fullCategories` | Printed labels identical to the original category names |
| `coverage.shortenedFields` | Shortening warnings outside category axes, grouped by field or legend |
| `coverage.omittedValueLabels` | Individual bar labels attempted but rejected for lack of room |
| `coverage.omittedNumericTicks` | Numeric labels skipped to avoid horizontal collisions |
| `coverage.missingReferenceLabel` | A reference line was drawn without a label |

## How a size is chosen

`build/chartur fit examples/routes.json` returns trial renders in `candidates`. Apply the dimensions in `recommended` to a copy of the input to reproduce the result.

Chartur starts with the requested size and tries an extra 200 pixels of height at the same width, subject to the 1,600 pixel height limit. It then tries 480 × 480, 680 × 520, 960 × 560, 1200 × 680, 1600 × 900 and 2400 × 1600, skipping duplicates and sizes that shrink either dimension.

If an annotated chart still has incomplete coverage, the planner also tries a square layout at 1440 × 1440 and a wide layout at 1920 pixels across with the greater of 640 pixels and the requested height. Changing the aspect ratio can leave room beside a point for its note. The same rules for duplicates and minimum dimensions apply. The planner tests at most ten sizes.

For classic charts with 2–32 categories on the x axis, two staggered rows can make room for more names. If even two rows would shorten names, Chartur can rotate the labels 90 degrees counterclockwise at the original font size. This requires at least three font sizes between adjacent ticks and enough height for the longest name to take at most a quarter of the plot. The same layout rules apply when rendering a size directly.

When a reference label cannot sit beside its line, Chartur looks for space above the plot for a matching dashed key and the full label. For a horizontal bar whose value would run past the available space, Chartur tries placing the number just above the bar’s end. The number must fit along the bar and clear the preceding row. These fallbacks leave the plot bounds unchanged.

The first difference in this list determines which layout wins.

1. More notes placed
2. Reference label present
3. Fewer shortened fields
4. Fewer skipped numeric tick labels
5. More complete category names
6. More category names visible
7. Fewer rejected value labels

The first candidate wins a tie. Search stops at full coverage. A candidate that cannot fit a plot returns an error. The operation fails if every candidate fails. Inspect the chosen report for remaining warnings even when `fullCoverage` is true. That flag refers only to the measurements above. It does not detect tiny bars or guarantee that every bar has a value label. Bar labels are only attempted for unstacked single-series bars without notes or a reference line.

## Limitations

This is a finite search. A different size may work better. Blood estimates text advances without querying a browser. Long labels can be abbreviated, and closely related names can become difficult to tell apart. The generated SVG contains its own title, description and language. The script-free HTML export adds an exact table of the numeric values.

`node tests/fit.cjs` generates 500 repeatable combinations across all ten chart types. It re-renders original and recommended sizes in Chromium and checks visible and complete category counts, ambiguous labels, contrast and text bounds. Every 25th plan is also compared to native output.
