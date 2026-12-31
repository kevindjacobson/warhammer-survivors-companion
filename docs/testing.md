# Build and test the companion

Run the commands below from the repository root on macOS or Linux. The tests need a C compiler, Node.js 22.7 or later and Python 3. Only the package build needs [LLVM-MinGW](https://github.com/mstorsjo/llvm-mingw/releases) and `shasum`. For v0.2.4 I used LLVM-MinGW 20261215 UCRT on macOS.

```sh
sh test.sh
export LLVM_MINGW="/path/to/extracted/llvm-mingw"
sh test-package.sh
sh pack.sh
shasum -a 256 warhammer-survivors.ddcompanion
```

To check icon loading, run `sh test.sh "/path/to/WarhammerSurvivors_Data/resources.assets"`. Keep game files outside this checkout.

The [reader](../game-src/reader.c) samples the game. The [bridge](../game-src/main.c) sends changes to the [page](../page/). If you add a runtime file, list it in [pack.sh](../pack.sh). The package test plants a sample save, an extra script and a game asset and checks that the archive excludes them.

## Replay both campaigns

Install Chrome or Chromium. Set `CHROME` to the executable path if needed.

```sh
node tests/replay.mjs --package warhammer-survivors.ddcompanion
node tests/replay.mjs --campaign aos --seed 40000 --save tests/profiles/aos-first-rescue.json
node tests/replay.mjs --serve --seed 40001
```

The harness sends simulated game objects through the C reader and bridge. A browser loads the companion page and checks it at 538 × 403 and 538 × 379. Tests cover four choices when the game registers only three standard controls, pausing, boss timing, discoveries, final stats and restarting the stage. Check DLL loading and the Android connection on the handheld.

| Option | Effect |
| --- | --- |
| `--campaign aos` or `--campaign 40k` | Run one campaign. By default the test runs The Great Parch and Imperial Bastion. |
| `--seed 40000` | Shuffle the four simulated cards with a 32-bit unsigned seed. The default is 40000. |
| `--trace /tmp/warhammer-trace.json` | Write inputs and reader messages to a new file. |
| `--save PATH` | Read discovery and evolution flags from a profile. Use a [sample](../tests/profiles/) or a private copy of your Steam `SaveData`. |
| `--assets PATH` | Read icons from your own `resources.assets`. |
| `--serve` | Serve the viewer and optional icons on loopback. Stop with Ctrl+C. |
| `--package PATH` | Load the page from a built package. The default uses source files. |

Keep personal saves and traces outside the repository. The samples lack most of the data the game needs. Never install them as saves.

## Rebuild the offline viewer

Install the `esbuild` CLI or set `ESBUILD` to its executable path. Run the export with a new output filename.

```sh
node tests/export.mjs Warhammer-Companion-Replay.html
```

Open the HTML file and choose **Age of Sigmar**, **Fresh campaign** and seed **40000**. The Great Parch starts with three discoveries. The replay picks slots 2, 4 and 3 at 00:45, 00:53 and 01:07. The boss is due at 01:00. At 01:23 the recap shows your final gear. Step forward once more to start the same stage with a fresh build.

The export contains simulated runs only. The seed controls the order of cards in the viewer. It has no effect on the Steam game.
