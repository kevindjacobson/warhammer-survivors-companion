# Warhammer Survivors Companion

Keep the action on the top screen and your build on the bottom. This unofficial DroidDeck companion follows player one in the Steam version of **Warhammer Survivors** on the AYN Thor.

[Download from Releases](https://github.com/kevindjacobson/warhammer-survivors-companion/releases) · [Install](#install) · [Build from source](#build-from-source) · [Report a problem](https://github.com/kevindjacobson/warhammer-survivors-companion/issues/new/choose)

| Build · example loadout | Ahead · live run |
| --- | --- |
| ![Four evolution hints showing a ready chest, two level targets and a missing Tape Measure](docs/build.png) | ![The next Ripper swarm pinned above a scrolling list of estimated wave times](docs/ahead.png) |

## Install

You need the Steam game (app **3669620**) and a DroidDeck installation with **Companions**. This package loads a native Windows DLL. Back up your save first and check for any existing mod that uses `version.dll` in the game folder. Two mods cannot occupy that path at once.

1. Close the game. Download **warhammer-survivors.ddcompanion** from the release assets onto the handheld. Keep the file intact. The GitHub source archives are for developers.
2. In DroidDeck, open **More → Companions**. Use **Browse** to select the download, or **Import** if DroidDeck already lists it under `Download/DroidDeck/Companions/`.
3. Enable the companion for **Warhammer Survivors** and launch the game through DroidDeck.
4. Open **Companion** on the lower screen. At the main menu you should see **Ready for a run**. Start a mission to see **Build**.

To update, close the game and import the new package. To turn it off, close the game, disable the companion in DroidDeck and relaunch.

## During a run

- **Build** shows the clock, level, HP, kills, run gold and equipment. Green pips show current ranks. Tap a piece of gear for its name and level, or a recipe for full details. Each recipe names a missing item or shows the current and required levels of the gear to upgrade. Tapping reveals hidden results. Tap again to collapse the details.
- **Level up** opens automatically. Compare the offered upgrades, their next ranks and their evolution paths. Make your selection in the game on the top screen. A suggestion is the companion's recommendation.
- **Ahead** keeps the next event at the top as you scroll. Times come from the stage schedule. Actual spawns and chest drops can vary.
- **Still to find** lists uncollected relics, rescues and paint pots associated with the stage. Some need prerequisites. This is a checklist, so a listed item may be absent from the current run. Repeat pickups are omitted.
- **Setup** shows the connection status. Turn off **Hints** to hide the schedule, discoveries and evolution advice.

### Compatibility

Tested on AYN Thor with the Steam game reporting **3.0.2**, primarily in Warhammer 40,000. The four-choice level-up case has an automated regression test. A live four-choice roll after the fix and a full Age of Sigmar run still need confirmation. Game updates can affect the reader and icons.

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

## Build from source

Use macOS or Linux with a C compiler, Node.js 22.7+ or 24+, Python 3, `shasum` and [LLVM-MinGW](https://github.com/mstorsjo/llvm-mingw/releases). The 0.2.2 build used LLVM-MinGW 20261215 UCRT on macOS. The reader and bridge tests use synthetic game data and run without the game or cross-compiler.

```sh
sh test.sh
export LLVM_MINGW="/absolute/path/to/extracted/llvm-mingw"
sh test-package.sh
sh pack.sh
shasum -a 256 warhammer-survivors.ddcompanion
```

To exercise the icon parser too, run `sh test.sh "/path/to/WarhammerSurvivors_Data/resources.assets"` against your own local installation. Keep that file outside the repository.

The reader is in [game-src/reader.c](game-src/reader.c), the native bridge in [game-src/main.c](game-src/main.c), and the bottom-screen UI in [page/](page/). When adding a UI file, add it to the explicit list in [pack.sh](pack.sh).

## Credits

Adapted from [Simon Holmes’ Vampire Survivors companion](https://github.com/srsholmes/droiddeck-mods/tree/c354a5bdb60605e8bcacba7f2640af14c76f4bdf/mods/vampire-survivors) under the [MIT license](LICENSE). See [NOTICES.md](NOTICES.md) for attribution.

This independent fan project is unaffiliated with the game developers, Games Workshop and DroidDeck. Game names and artwork shown in screenshots belong to their respective owners.
