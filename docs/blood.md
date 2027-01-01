# Use Chartur in a Blood program

The [bike counter example](../examples/blood/main.blood) renders five days of illustrative data. Tuesday and Friday have negative balances. The counter was offline on Wednesday, so the SVG leaves a gap and the report counts one missing observation.

## Run an independent consumer

From the Chartur checkout, with Blood 0.0.28 installed, create a new workspace next to it. Pick an unused directory name. The helper refuses to overwrite an existing directory.

```sh
./examples/blood/create.sh ../bike-demo
cd ../bike-demo
blood check
blood test
blood build chartdemo.main -o chartdemo
./chartdemo > bikes.svg
./chartdemo inspect > bikes.json
```

Open `bikes.svg` and check `bikes.json` for `"rows":5`, `"marks":4` and `"missing":1`. The two commands use the same call to `chartur.render`. The demo chooses which output field to print. The application needs Blood and its native linker to build. It runs without a browser, a JavaScript runtime or the Chartur CLI.

The [helper](../examples/blood/create.sh) copies the example and Chartur’s root library sources into a fresh workspace. All files are local copies. Changes made to the original library after that point will leave this snapshot unchanged.

## Connect an existing workspace

Blood 0.0.28 requires a path dependency to be a real directory inside the same workspace. An absolute path to a separate checkout and a symbolic link both failed that check. The demo uses this layout.

```text
bike-demo/
  workspace.blood
  package.blood
  main.blood
  consumer_tests.blood
  chartur/
    package.blood
    …library sources…
```

For an existing application at the workspace root, copy the generated `bike-demo/chartur/` directory into the root and add `"chartur"` to the existing workspace members. The demo's [workspace](../examples/blood/workspace.blood) contains this declaration.

```blood
Workspace { members: [".", "chartur"], toolchain: "0.0.28" }
```

Add the dependency to the application's [package manifest](../examples/blood/package.blood). The path is relative to that manifest. For an app in a sibling directory, use `"../chartur"` and list both directories as workspace members.

```blood
deps: [Dep { name: "chartur", source: .Path { path: "chartur" } }]
```

The example calls the public namespace directly. The renderer is pure. The demo requests `.Env` for command-line arguments and `.Stdio` for printing.

## Draw and inspect

```blood
let chart = chartur.Chart {
    spec: chartur.Spec { kind: "bar", title: "Net arrivals" },
    categories: ["Mon", "Tue", "Wed", "Thu", "Fri"],
    series: [chartur.Series {
        name: "Bikes",
        values: [14.0, -8.0, 0.0, 9.0, -3.0],
        valid: [true, true, false, true, true]
    }]
}
let output = chartur.render(chart)
```

Use `kind` in Blood and `type` in a JSON chart. Each series has one numeric slot per category. Omit `valid` if every observation is present. Otherwise, each false entry suppresses the corresponding slot, including the zero placeholder above.

| Call | Return value | Useful fields |
| --- | --- | --- |
| `chartur.parse_csv(text, spec)` | `Chart` | `categories`, `series`, `error` |
| `chartur.parse_json(text)` | `Chart` | `spec`, `xs`, `error` |
| `chartur.render(chart)` | `Output` | `svg`, `report` as JSON text, `coverage`, `error` |
| `chartur.fit(chart)` | `Plan` | `width`, `height`, `report`, `error` |
| `chartur.render_page(chart)` | `Page` | `html`, `error` |

Check `.error.is_empty()` before using each result. A successful render may still include layout warnings in `.report`. The [consumer tests](../examples/blood/consumer_tests.blood) demonstrate equivalent CSV and JSON inputs, a responsive page and invalid input handling.

From the original Chartur root, run `./tests/consumer.sh` to reproduce the isolated build and verify the SVG against its report. This extra check uses Node.js for assertions and removes the temporary workspace when it finishes.
