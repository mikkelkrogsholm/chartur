#!/bin/sh
# Exercise the compiled command, including exit status, stdin and file handling.
set -eu
binary=${1:-"$(dirname "$0")/../build/chartur"}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

expect_failure() {
    if "$binary" "$@" >"$tmp/stdout" 2>"$tmp/error"; then
        echo "Expected failure running chartur $*" >&2
        exit 1
    fi
    test ! -s "$tmp/stdout"
    node -e 'const e = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))
        if (typeof e.error !== "string" || !e.error.length) process.exit(1)' "$tmp/error"
}

printf 'City;Notes;A;B\r\nÅrhus;text;1,5;2\r\nOdense;other;3;5\r\n' >"$tmp/data.csv"
cp "$tmp/data.csv" "$tmp/original"
"$binary" render "$tmp/data.csv" --type bar --x City --y B,A --title "Årets tal" \
    --width 900 --height 540 --locale da --zero -o "$tmp/output.svg"
grep -q '<svg' "$tmp/output.svg"
grep -q 'width="900" height="540"' "$tmp/output.svg"
grep -q 'Årets tal' "$tmp/output.svg"
"$binary" inspect - --x City --y A <"$tmp/data.csv" >"$tmp/csv.json"

printf '%s\n' '{"title":"Trend","categories":["A","B"],"series":[{"name":"km","values":[5,7]}]}' >"$tmp/data.json"
"$binary" inspect "$tmp/data.json" --output "$tmp/file.json"
"$binary" inspect - <"$tmp/data.json" >"$tmp/stdin.json"
for report in "$tmp/file.json" "$tmp/stdin.json" "$tmp/csv.json"; do
    node -e 'const r = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))
        if (r.rows !== 2 || r.series !== 1 || r.marks !== 2 || r.error) process.exit(1)' "$report"
done
"$binary" render - <"$tmp/data.json" >"$tmp/stdout.svg"
grep -q 'Trend' "$tmp/stdout.svg"

expect_failure inspect "$tmp/absent.json"
printf '{invalid' | expect_failure inspect -
printf '\377' | expect_failure render -
printf 'x,y\na,bad\n' | expect_failure render -
expect_failure render "$tmp/data.csv" --y A -o "$tmp/./data.csv"
cmp "$tmp/data.csv" "$tmp/original"
echo 'Chartur CLI checks passed'
