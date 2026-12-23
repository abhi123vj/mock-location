#!/usr/bin/env bash
# Packages extension/ as dist/mock-location-<version>.zip for the Chrome Web Store.
set -euo pipefail
here="$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")"
version="$(sed -n 's/^ *"version": "\(.*\)",$/\1/p' "$here/extension/manifest.json")"
out="$here/dist/mock-location-$version.zip"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

cp -r "$here/extension/." "$tmp"
# "key" fixes the ID of the unpacked extension. The store assigns its own and rejects the field.
sed -i '/^ *"key":/d' "$tmp/manifest.json"

mkdir -p "$here/dist"
rm -f "$out"
(cd "$tmp" && zip -qrX "$out" .)
echo "Built $out"
