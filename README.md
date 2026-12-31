# Warhammer Survivors Companion

See which upgrade goes with your weapon on the AYN Thor's bottom screen. This unofficial DroidDeck companion follows player one in both campaigns of the Steam game.

[Download the companion](https://github.com/kevindjacobson/warhammer-survivors-companion/releases/latest/download/warhammer-survivors.ddcompanion) · [Release notes and offline replay](https://github.com/kevindjacobson/warhammer-survivors-companion/releases/latest) · [Build and test](docs/testing.md)

| Level up | Build |
| --- | --- |
| [![Four upgrades on Imperial Bastion. The companion pairs Bugman's Tankard with Shield of Faith.](docs/level-up.png)](docs/level-up.png) | [![The game above the current gear, stage discovery and evolution recipes on the Thor.](docs/build.png)](docs/build.png) |
| **Ahead** | **Last run** |
| [![The next Clanrat swarm stays above the schedule on The Great Parch.](docs/ahead.png)](docs/ahead.png) | [![The Great Parch recap shows 649 kills in 4 minutes and 56 seconds.](docs/last-run.png)](docs/last-run.png) |

These are paired captures from an AYN Thor. Open any image to see both screens at full size.

## Install

You need Warhammer Survivors on Steam (app 3669620) and a version of DroidDeck with **Companions**. Back up your save first. The package loads a native Windows DLL. If another mod uses `version.dll` in the game folder, resolve that conflict before installing.

1. Close the game. Download **warhammer-survivors.ddcompanion** to the handheld. Leave it packed.
2. In DroidDeck, open **More**, then **Companions** and **Installed**. Tap **Browse** and choose the file. If you put it in `Download/DroidDeck/Companions/`, tap **Import** beside its name.
3. Check that Warhammer Survivors shows **On**. Launch the game through DroidDeck and open **Companion** on the lower screen.
4. Look for **Ready for a run** at the main menu. Start a mission to see your build.

To update, close the game and import the new package. To disable it, close the game, turn the companion off in DroidDeck and relaunch.

## During a run

**Build** shows your stats, weapons and passives. Tap an icon for the name and level. If you have Tempest Axes, the recipe shows **Needs Sabaton**. Pick up a Sabaton and the same card shows how far the axes are from level 8. Tap the recipe for details, including the result if you haven't discovered it yet.

**Level up** lists the choices in the same order as the game. Green squares show current ranks. Gold marks the rank you'd gain. Make your pick on the top screen. If the fourth panel explains Chance, you have [three choices](docs/three-choices.png).

**Ahead** keeps the next event visible as you scroll. The countdown tracks the next boss that can drop an evolution chest. The boss still has to die. A regular chest can come sooner. Times are estimates, and pausing stops the clock.

Tap **Still to find** for the stage's missing relics, rescues and paint pots. Some have prerequisites and may be absent from this run. The list skips ordinary pickups.

**Last run** keeps the final stats and gear until you start another mission or close the session. Turn **Hints** off in **Setup** to hide recipes, suggestions, events and discoveries.

## Compatibility and privacy

Tested on an AYN Thor with Steam game version 3.0.2 on Imperial Bastion and The Great Parch. Live tests included four selectable upgrades in 40K. Game updates can change how the reader finds items and events.

DroidDeck loads `version.dll` with a session token. It reads game state twice a second and sends changes to DroidDeck on `127.0.0.1`. The page reads icons from your own `WarhammerSurvivors_Data/resources.assets`. The package contains no game files.

The companion writes a diagnostic log beside the game and stores the Hints setting locally. It never edits saves or sends game inputs.

## Troubleshooting

| What you see | What to check |
| --- | --- |
| Waiting for DroidDeck | Enable the companion before launch and check for another `version.dll`. |
| Letters instead of icons | Check the icon count in Setup. A game update may have moved the icons. |
| Reader paused | Close the game. Turn the companion off and back on, then relaunch. |
| Missing choice or event | Capture both screens before you pick. Note the campaign, stage and run time. |

[Report a problem](https://github.com/kevindjacobson/warhammer-survivors-companion/issues/new/choose) with the versions shown in Setup. Copy any relevant lines from `warhammer-survivors-companion.log` before relaunching. Remove personal details and keep saves and game files private.

## Try it offline

Open **Warhammer-Companion-Replay.html** from the [release](https://github.com/kevindjacobson/warhammer-survivors-companion/releases/latest) in a desktop browser. Choose a campaign and use the arrow keys to step through a simulated run. The viewer uses initials until you load your own `resources.assets`. It works without Steam, a save file or a handheld.

## Credits

Adapted from [Simon Holmes' Vampire Survivors companion](https://github.com/srsholmes/droiddeck-mods/tree/c354a5bdb60605e8bcacba7f2640af14c76f4bdf/mods/vampire-survivors) under the [MIT license](LICENSE). See [NOTICES.md](NOTICES.md).

This fan project is independent of the game developers, Games Workshop and DroidDeck. The game names and artwork in the screenshots belong to their respective owners.
