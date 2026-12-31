#!/bin/sh
set -eu
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cc -std=gnu11 -O1 -o "$tmp/harness" game-src/test/harness.c game-src/reader.c -lm
cc -std=gnu11 -O1 -pthread -Igame-src/test/windows -o "$tmp/bridge" game-src/test/main-harness.c
node test.mjs "$tmp/harness" "$tmp/bridge" "$@"
node test-page.mjs
sh tests/compile.sh "$tmp/campaigns"
node tests/check.mjs "$tmp/campaigns"
