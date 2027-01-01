#!/bin/sh
# A separate workspace ensures this consumer can only call Chartur's public API.
set -eu
root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
tmp=$(mktemp -d "${TMPDIR:-/tmp}/chartur-consumer.XXXXXXXX")
trap 'rm -rf -- "$tmp"' EXIT
demo="$tmp/bike demo"
"$root/examples/blood/create.sh" "$demo"
if "$root/examples/blood/create.sh" "$demo" 2>/dev/null; then
    echo "Expected an existing destination to be rejected" >&2
    exit 1
fi
test -z "$(find "$demo" -type l -print)"
cmp "$root/package.lock" "$demo/package.lock"
# Compile the quick start in a separate workspace.
cd "$root"
node - "$demo/consumer_tests.blood" <<'JS'
const fs = require('node:fs');
const readme = fs.readFileSync('README.md', 'utf8');
const block = lang => readme.split('```' + lang + '\n')[1].split('```')[0].trim();
const blood = block('blood').split('\n').map(line => '    ' + line).join('\n');
fs.appendFileSync(process.argv[2], `
test "README builder and JSON share the same rendering" {
${blood}
    assert result.error.is_empty()
    let json_result = chartur.render(chartur.parse_json(r#"${block('json')}"#))
    assert json_result.error.is_empty()
    assert result.svg == json_result.svg
}
`);
JS
(
    cd -- "$demo"
    blood pkg fetch --offline
    blood check --frozen
    blood lint --frozen
    blood test --frozen
    blood build --frozen chartdemo.main -o chartdemo
    ./chartdemo > bikes.svg
    ./chartdemo inspect > bikes.json
    ./chartdemo > again.svg
    cmp bikes.svg again.svg
    node <<'JS'
const assert = require('node:assert/strict');
const fs = require('node:fs');
const svg = fs.readFileSync('bikes.svg', 'utf8');
const report = JSON.parse(fs.readFileSync('bikes.json', 'utf8'));
assert.match(svg, /^<svg [^>]+role="img"/);
assert.match(svg, /<title>Bike arrivals minus departures at Nørreport<\/title>/);
assert.match(svg, /<\/svg>\s*$/);
assert.deepEqual([...svg.matchAll(/<rect data-row="(\d+)"/g)].map(m => Number(m[1])), [0,1,3,4]);
assert.equal(report.type, 'bar');
assert.equal(report.rows, 5);
assert.equal(report.marks, 4);
assert.equal(report.missing, 1);
assert.equal(report.bytes, Buffer.byteLength(svg));
assert.ok(report.domain[0] <= -8 && report.domain[1] >= 14);
console.log('Blood consumer passed. Five rows, four signed bars and one missing observation.');
JS
)

# Keep the preview in sync with both forms of the documented input.
build/chartur render examples/grammar/queues.csv --spec examples/grammar/queues.json > "$tmp/csv.svg"
build/chartur render examples/grammar/venues.json > "$tmp/json.svg"
cmp docs/queues.svg "$tmp/csv.svg"
cmp docs/queues.svg "$tmp/json.svg"
echo "README chart matches the CSV and JSON examples."
