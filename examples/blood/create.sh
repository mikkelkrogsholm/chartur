#!/bin/sh
# Create a Blood workspace with the example, library sources and lockfile.
set -eu
if [ "$#" -ne 1 ] || [ -z "$1" ]; then
    echo "Usage: $0 NEW_DIRECTORY" >&2
    exit 1
fi
example=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
root=$(dirname -- "$(dirname -- "$example")")
dest=$1
# Require a fresh directory so that no existing manifests are overwritten.
mkdir -- "$dest"
mkdir -- "$dest/chartur"
cp -- "$example/"*.blood "$dest/"
cp -- "$root/package.lock" "$dest/"
for file in "$root/"*.blood; do
    case "${file##*/}" in
        workspace.blood|*_tests.blood) continue ;;
    esac
    cp -- "$file" "$dest/chartur/"
done
