# Warhammer Survivors Companion

Keep the action on the top screen and your build on the bottom. This unofficial DroidDeck companion follows player one in the Steam version of **Warhammer Survivors** on the AYN Thor.

[Download from Releases](https://github.com/kevindjacobson/warhammer-survivors-companion/releases) · [Install](#install) · [Try a replay](#replay-a-run) · [Build from source](#build-from-source) · [Report a problem](https://github.com/kevindjacobson/warhammer-survivors-companion/issues/new/choose)

| Build | Ahead |
| --- | --- |
| ![Four evolution hints showing a ready chest, two level targets and a missing Tape Measure](docs/build.png) | ![The next Ripper swarm pinned above a scrolling list of estimated wave times](docs/ahead.png) |
| **Level up** | **Last run** |
| ![Four Great Parch offers with gold pips previewing the next rank](docs/level-up.png) | ![A Desert Wasteland recap with time, level, kills, gold and a full loadout](docs/last-run.png) |

These examples use simulated runs. Item icons come from a local game installation.

## Install

You need the Steam game (app **3669620**) and a DroidDeck installation with **Companions**. This package loads a native Windows DLL. Back up your save first and check for any existing mod that uses `version.dll` in the game folder. Two mods cannot occupy that path at once.

1. Close the game. Download **warhammer-survivors.ddcompanion** from the release assets onto the handheld. Keep the file intact. The GitHub source archives are for developers.
2. In DroidDeck, open **More → Companions → Installed**. Use **Browse** to select the download, or **Import** if DroidDeck already lists it under `Download/DroidDeck/Companions/`.
3. Enable the companion for **Warhammer Survivors** and launch the game through DroidDeck.
4. Open **Companion** on the lower screen. At the main menu you should see **Ready for a run**. Start a mission to see **Build**.

To update, close the game and import the new package. To turn it off, close the game, disable the companion in DroidDeck and relaunch.

## During a run

- **Build** shows the clock, level, HP, kills, run gold and equipment. Green pips show current ranks. Tap a piece of gear for its name and level, or a recipe for full details. Each recipe names a missing item or shows the current and required levels of the gear to upgrade. Tapping reveals hidden results. Tap again to collapse the details.
- **Level up** opens automatically. Green pips show the ranks you have. A gold pip marks the rank you would gain, including the first rank of new gear. Make your selection in the game on the top screen. A suggestion is the companion's recommendation.
- **Ahead** keeps the next event at the top as you scroll. **Build** and **Ahead** count down to the next scheduled boss that can drop an evolution chest. Pausing the game pauses the countdown. “Now” marks the first five seconds of that window. “Possible” marks a chance drop. Actual spawns, kills and rewards can vary.
- **Still to find** lists uncollected relics, rescues and paint pots associated with the stage. Tap the names to open the full checklist in **Ahead**. Some need prerequisites. This is a checklist, so a listed item may be absent from the current run. Repeat pickups are omitted.
- **Last run** shows the last recorded stage, time, level, kills, gold and loadout. It stays available until a new run starts or the game session closes.
- **Setup** shows the connection status. Turn off **Hints** to hide the schedule, discoveries and evolution advice.

### Compatibility

Tested on AYN Thor with the Steam game reporting **3.0.2**, primarily in Warhammer 40,000. Automated replays cover four-choice rolls and the opening stages of both campaigns. A live four-choice roll and a complete Age of Sigmar mission still need confirmation. Game updates can affect the reader and icons.

## What runs on the device

DroidDeck loads `game/version.dll` into the game and supplies a session token. The DLL reads game state twice a second and sends changes to DroidDeck over a local connection on `127.0.0.1`. The bottom screen loads item icons from your installed copy of `WarhammerSurvivors_Data/resources.assets`. No icon download or account is required by the companion.

The companion does not edit saves, grant unlocks or choose upgrades. It writes a diagnostic log beside the game and stores the Hints preference locally. The package contains no game data files.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Waiting for DroidDeck | Enable the companion before launching the game. Check for a conflicting `version.dll`. |
| Ready for a run | This is expected at the main menu. Start a mission. |
| Letters in place of icons | Check the icon count in Setup and confirm the game files are available. A game update may have changed their layout. |
| Reader paused after several early exits | Close the game. Disable and re-enable the companion in DroidDeck, then launch again. |
| A choice or event is missing | Capture both screens at the same moment. A fourth slot that only explains Chance is a tip, not a selectable upgrade. |

For a bug report, include the game and companion versions and what happened. Copy any relevant lines from `warhammer-survivors-companion.log` before restarting. Review logs and screenshots for personal information. Keep game files and saves private.

## Replay a run

Open **Warhammer-Companion-Replay.html** from the release in a desktop browser. Choose a campaign, progress preset and seed. Use the timeline or arrow keys, or jump straight to an offer, the chest window or the recap. Optional **Load local icons** reads your own `resources.assets` in the browser. The viewer works offline and contains no game files or player saves.

For an easy regression check, start with **Age of Sigmar → Fresh campaign → 40000**. Look for three Great Parch discoveries, then step through slots **2, 4, 3** at 00:45, 00:53 and 01:07. The chest countdown should reach “Now” at 01:00. At 01:23 the recap shows the final equipment. The next step starts the same stage again with a clean loadout.

The seed controls the order of simulated level-up cards. The replay tests the companion without launching Warhammer, controlling its random number generator or sending game inputs.

## Build from source

Use macOS or Linux with a C compiler, Node.js 22.7+ or 24+, Python 3, `shasum` and [LLVM-MinGW](https://github.com/mstorsjo/llvm-mingw/releases). The 0.2.3 build used LLVM-MinGW 20261215 UCRT on macOS. The reader and bridge tests use synthetic game data and run without the game or cross-compiler.

```sh
sh test.sh
export LLVM_MINGW="/absolute/path/to/extracted/llvm-mingw"
sh test-package.sh
sh pack.sh
shasum -a 256 warhammer-survivors.ddcompanion
```

To exercise the icon parser too, run `sh test.sh "/path/to/WarhammerSurvivors_Data/resources.assets"` against your own local installation. Keep that file outside the repository.

### End-to-end tests

Run these commands from the project root with Chrome or Chromium installed. Set `CHROME` to its executable path if needed.

```sh
node tests/replay.mjs --package warhammer-survivors.ddcompanion
node tests/replay.mjs --campaign aos --seed 40000 --save tests/profiles/aos-first-rescue.json
node tests/replay.mjs --serve --seed 40001
```

The native harness feeds synthetic game objects through the production C reader and bridge. A browser adapter delivers those messages to the actual page. The test checks **538 × 403** and **538 × 379** layouts. It covers four choices with only three registered controls, paused time, chest timing, discoveries, final stats and restarting the same stage. Windows DLL injection and the Android transport require separate device checks.

- `--campaign` accepts `aos` or `40k`. Omitting it tests both The Great Parch and Imperial Bastion.
- `--seed` takes a 32-bit unsigned integer. The default is `40000`. Add `--trace /tmp/warhammer-trace.json` to record inputs and messages to a new file.
- `--save` reads only the relevant discovery and evolution flags from a local **copy** of a Steam `SaveData` profile. Keep copies and traces private and outside this checkout. [Sample profiles](tests/profiles/) are test inputs only. Never install them as game saves.
- `--assets` optionally reads the local icon file. With `--serve`, the page and optional icon source are available on a temporary loopback server. Stop it with Ctrl+C.
- `--package` tests the UI files in a built companion. By default tests use the source page.
- To rebuild the standalone viewer, install the `esbuild` CLI or set `ESBUILD` to its executable path and run `node tests/export.mjs Warhammer-Companion-Replay.html`. This export uses synthetic fixtures only.

The reader is in [game-src/reader.c](game-src/reader.c), the native bridge in [game-src/main.c](game-src/main.c), and the bottom-screen UI in [page/](page/). When adding a UI file, add it to the explicit list in [pack.sh](pack.sh).

## Credits

Adapted from [Simon Holmes’ Vampire Survivors companion](https://github.com/srsholmes/droiddeck-mods/tree/c354a5bdb60605e8bcacba7f2640af14c76f4bdf/mods/vampire-survivors) under the [MIT license](LICENSE). See [NOTICES.md](NOTICES.md) for attribution.

This independent fan project is unaffiliated with the game developers, Games Workshop and DroidDeck. Game names and artwork shown in screenshots belong to their respective owners.
