#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
cc -std=gnu11 -O1 -pthread -DCAMPAIGN_REPLAY -Igame-src/test/windows \
  -o "$1" game-src/test/harness.c game-src/reader.c -lm
