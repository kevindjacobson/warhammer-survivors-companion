#!/bin/sh
set -eu
cd "$(dirname "$0")"
bin="${LLVM_MINGW:?Set LLVM_MINGW to the llvm-mingw toolchain directory}/bin"
mkdir -p ../game
hash=$(cat main.c reader.c reader.h version.def | shasum -a 256 | cut -c1-64)
"$bin/x86_64-w64-mingw32-clang" -std=gnu11 -O2 -Wall -Wextra -Werror -Wno-gnu-statement-expression -fms-extensions \
  -DSOURCE_HASH="\"$hash\"" -shared -static -s -Wl,--no-insert-timestamp -Wl,--kill-at \
  -o ../game/version.dll main.c reader.c version.def -lws2_32 -luser32
count=$("$bin/llvm-objdump" -p ../game/version.dll | grep -cE '^ +[0-9]+ +0x[0-9a-f]+ +(GetFileVersionInfo|Ver)')
[ "$count" = 17 ] || { echo "expected 17 exports, found $count" >&2; exit 1; }
: >../game/warhammer-survivors-companion.log
