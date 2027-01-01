# Chartur CLI cookbook

Run these commands from the project root after `./build.sh`. All three datasets are synthetic. Files written below go into `build/`.

## Show a missing measurement in Danish

[temperatur.csv](../examples/temperatur.csv) uses semicolons and decimal commas. The inland station has no April reading. Negative winter temperatures and the missing spring reading have different meanings. Leave the missing cell empty.

```sh
build/chartur inspect examples/temperatur.csv --locale da --unit ' °C'
build/chartur render examples/temperatur.csv --locale da --unit ' °C' \
  --title 'Temperatur ved kysten og i indlandet' --source 'Eksempeldata' \
  -o build/temperatur.svg
build/chartur html examples/temperatur.csv --locale da --unit ' °C' \
  --title 'Temperatur ved kysten og i indlandet' --source 'Eksempeldata' \
  -o build/temperatur.html
```

Expect seven rows, two series, 13 observations and one missing cell. Open the HTML file and expand **Vis data**. April reads **Mangler** for Indland. The page embeds three SVG layouts and switches between them with CSS.

## Find space for long labels

[routes.json](../examples/routes.json) compares walking times with a dumbbell chart. The label column can widen to show more complete names while reserving space for the plot and numeric ticks. Use `fit` to check the requested size and try larger sizes if needed.

```sh
build/chartur fit examples/routes.json -o build/routes-fit.json
node -e 'const chart = require("./examples/routes.json")
  const {recommended} = require("./build/routes-fit.json")
  console.log(JSON.stringify({...chart, ...recommended}))' |
  build/chartur render - -o build/routes.svg
```

At 360 × 420 pixels all six names and five numeric ticks fit, so the planner keeps the requested size. The plan includes `recommended`, `fullCoverage` and the reports for every tested candidate. Passing `-` reads the updated chart from stdin and leaves the original file alone.

## Compare two curves

[power.json](../examples/power.json) uses the `difference` type for solar output and demand. Its annotation targets row 3 and series 0, the 14:00 solar reading. Set labels and chart options inside the JSON file.

```sh
build/chartur inspect examples/power.json
build/chartur render examples/power.json -o build/power.svg
```

Check `annotationsPlaced` for the expected single annotation. At 14:00 the workshop generates 4.1 kW and consumes 2.1 kW. The surplus is 2 kW. See the [schema guide](schema.md) for all input constraints.

Run `node tests/cookbook.cjs` to check these examples against the built CLI.
