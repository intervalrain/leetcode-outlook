#!/bin/sh
# Builds dist/leetcode-outlook-<version>.zip for a GitHub release: only what the extension needs at run time.
set -eu
cd "$(dirname "$0")/.."
version=$(node -p "require('./manifest.json').version")
[ "$version" = "$(node -p "require('./package.json').version")" ] || { echo "manifest.json and package.json versions differ" >&2; exit 1; }
[ -z "$(git status --porcelain)" ] || { echo "Uncommitted changes: commit first, so the zip matches a commit" >&2; exit 1; }
zip_file="dist/leetcode-outlook-$version.zip"
mkdir -p dist
rm -f "$zip_file"
zip -qr -X "$zip_file" LICENSE manifest.json _locales icons popup src -x '*.DS_Store'
echo "$zip_file"
