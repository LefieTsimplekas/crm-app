#!/usr/bin/env bash
set -euo pipefail

output=${1:-_site}

mkdir -p "$output/legacy" "$output/next" "$output/demo"
cp -R web/dist/. "$output/"
cp -R icons img "$output/"

cp index.html manifest.webmanifest sw.js "$output/legacy/"
cp -R icons img "$output/legacy/"
cp .github/pages/next/index.html .github/pages/next/sw.js "$output/next/"

cp -R web/dist-demo/. "$output/demo/"
cp -R icons img "$output/demo/"
