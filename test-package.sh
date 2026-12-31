#!/bin/sh
# Exercise the packager in a disposable copy. No game files required.
set -eu
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -r "$tmp"' EXIT
cp -R LICENSE NOTICES.md companion.json game-src pack.sh page "$tmp/"
cd "$tmp"
mkdir -p tests/profiles
echo private > tests/profiles/SaveData
echo private > page/SaveData
echo private > page/stray.js
echo private > page/art/resources.assets
sh pack.sh clean.ddcompanion
python3 - <<'PY'
import json, zipfile
from pathlib import Path
with zipfile.ZipFile('clean.ddcompanion') as pkg:
    manifest = json.loads(pkg.read('companion.json'))
    names = set(pkg.namelist())
    assert 'page/stray.js' not in names and 'page/art/resources.assets' not in names, names
    assert not any('SaveData' in name or name.startswith(('tests/', 'game-src/')) for name in names)
    assert manifest['page'] in names and {'LICENSE','NOTICES.md'} <= names
    assert manifest['permissions'] == ['game-files:read']
    assert manifest['link']['token'] and manifest['link']['listen'].startswith('tcp://127.0.0.1:')
    assert {f['from'] for f in manifest['install']['files']} == {
        'game/version.dll', 'game/warhammer-survivors-companion.log'}
    assert pkg.read('game/warhammer-survivors-companion.log') == b''
    assert pkg.read('game/version.dll').startswith(b'MZ')
    for name in names:
        assert pkg.read(name) == Path(name).read_bytes(), name
print('Package contents and local-only manifest OK')
PY
