# Chart input for agents

[chartur.schema.json](../chartur.schema.json) is a standalone JSON Schema Draft 2020-12 document. Use the root schema for a complete chart. Use the `#/$defs/csvOptions` fragment when the host passes a separate CSV string. Both entry points reject unknown properties. Chartur reads defaults when fields are absent.

This JSON chart renders with the default line type. The middle observation in the first series is missing. The second series has a measured zero at the same row.

```json
{
  "categories": ["Jan", "Feb", "Mar"],
  "series": [
    { "name": "North", "values": [4, null, 7] },
    { "name": "South", "values": [2, 0, 3] }
  ]
}
```

| Input | Requirements |
| --- | --- |
| Standard JSON chart | 1–8 series, 1–10,000 rows, at least one numeric observation, values between −10¹² and 10¹² |
| `scatter` | Numeric `xs` array matching each series. Omit `categories` to derive labels from `xs` |
| `slope` | Exactly two rows |
| `dumbbell`, `difference` | Exactly two series |
| `compact: true` | Only `line` or `area`. See [compact paths](compact.md) |
| `annotations` | Up to eight objects. `row` and optional `series` are zero-based. Text is required |
| CSV options | Use `x` for one header and `y` for a comma-separated list of headers. Omit both to select the first column and all remaining columns respectively |

A CSV options object can look like `{"type":"line","x":"Måned","y":"Kyst,Indland","locale":"da"}`. Keep `categories`, `series` and `xs` out of this object. CSV uses comma, semicolon or tab as determined by the first unquoted separator. A row can have up to 128 columns before selection. Empty numeric fields create gaps.

## Runtime checks

Validate the object against the schema, then run `build/chartur inspect chart.json` before publishing. The CLI writes a JSON report to stdout on success. A failure returns a nonzero status and a JSON object with an `error` string on stderr. Review the report’s warnings and coverage even on success. The [cookbook](cookbook.md) includes a sizing example.

The runtime enforces constraints that depend on the input bytes, relationships between fields or final layout.

- Every series, category array and scatter coordinate array must have the same row count. The highlighted row and annotation indices must exist in the actual dataset.
- The total input limit is 4 MiB. Prefixes and units are each limited to 64 UTF-8 bytes. Annotation text is limited to 180 UTF-8 bytes. JSON Schema counts Unicode characters for `maxLength`, so multibyte text can pass that check and exceed the byte limit.
- Use integer literals for sizes and indices. The parser can distinguish `480` from `480.0` and rejects duplicate object keys and nonzero numbers too small to represent. A validator working on a decoded JavaScript object can lose these distinctions.
- Inputs still need a representable axis range and enough room for the plot. A valid schema cannot guarantee label placement.

## Test the contract

Build Chartur first. These commands install an isolated Ajv validator without changing project dependencies.

```sh
export CHARTUR_SCHEMA_ROOT="$(mktemp -d)"
npm install --prefix "$CHARTUR_SCHEMA_ROOT" --ignore-scripts --no-audit --no-fund --save-exact ajv@8.17.1
node tests/schema.cjs
```

[The test](../tests/schema.cjs) compiles both entry points in strict mode, checks the gallery and cookbook JSON files, compares valid and invalid fixtures with the native CLI, and exercises CSV options in WebAssembly. It also checks six cases that pass schema validation but must fail at runtime.
