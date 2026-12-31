#!/bin/sh
set -eu
cd "$(dirname "$0")"
sh game-src/build.sh
dest=${1:-"$PWD/warhammer-survivors.ddcompanion"}
python3 - "$dest" <<'PY'
import sys
import zipfile
from pathlib import Path

# Explicit inputs keep personal files and local test data out of releases.
files = [
    "LICENSE", "NOTICES.md", "companion.json",
    "game/version.dll", "game/warhammer-survivors-companion.log",
    "page/art/icons.js", "page/art/ranges.js", "page/art/unity.js",
    "page/index.html", "page/logic/chests.js", "page/logic/choices.js",
    "page/logic/gear.js", "page/logic/recipes.js", "page/main.css", "page/main.js",
]
for name in files:
    path = Path(name)
    if not path.is_file() or path.resolve() != Path.cwd() / path:
        raise SystemExit(f"Missing or symlinked package input: {name}")

with zipfile.ZipFile(sys.argv[1], "w") as package:
    for name in files:
        # A fixed timestamp makes repeat builds comparable.
        package.writestr(zipfile.ZipInfo(name), Path(name).read_bytes(), zipfile.ZIP_DEFLATED)
PY
