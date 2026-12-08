# Baron G58 Enhanced (MSFS 2024)

A reworked flight model and systems for the stock MSFS 2024 Beechcraft Baron G58. It's packaged as a **separate "Enhanced" variant** of the stock aircraft, so you can fly it back to back with the original.

Status: **scaffold.** No tuning yet. The stock baseline still needs to be dumped and committed (see below).

## How it hooks in

MSFS 2024 aircraft are modular (`common/` + `presets/`). This package adds a preset under the stock Baron's own folder. Each preset cfg starts with `[MODULAR_MERGE] auto = true` and lists **only the values that change**. Everything else is inherited from stock. Background, the rejected alternatives and the open questions are in [`docs/msfs2024-modding-notes.md`](docs/msfs2024-modding-notes.md).

## Layout

```
msfs_baron_g58_enhancements.xml          Dev Mode project file (open this in the sim)
PackageDefinitions/
  cessnadav-aircraft-baron-g58-enhanced.xml   package definition (ModularSimObject)
  cessnadav-aircraft-baron-g58-enhanced/ContentInfo/thumbnail.jpg
PackageSources/SimObjects/Airplanes/asobo_baron_g58/      <- must match the stock VFS folder name
  presets/cessnadav/baron_g58_enhanced/
    config/flight_model.cfg     flight-model chat
    config/engines.cfg          systems chat
    config/systems.cfg          systems chat
    config/aircraft.cfg         variant title / UI strings
    config/attached_objects.cfg verbatim copy of the stock preset's (TODO)
    thumbnail/                  placeholder art
reference/stock-2024/           unmodified stock cfg files (reference only, not packaged)
docs/tuning-log.md              flight model changes: parameter, old -> new, reason, in-sim result
docs/systems-tuning-log.md      systems changes + test profiles (run-up, takeoff FF, LOP, feather, electrical)
docs/msfs2024-modding-notes.md  mechanism, build loop, gotchas, open questions
docs/systems-notes.md           which cfg section holds which system, ownership, systems open questions
docs/reference/g58-reference-data.md   POH / Continental targets, each with a source
tools/validate.py               lint: merge headers, folder names, thumbnails, typo check vs stock
tools/effective.py              list preset overrides next to the stock value they replace
```

## First-time setup

1. **Dump the stock files** into `reference/stock-2024/` (steps in [its README](reference/stock-2024/README.md)). While you're in the VFS:
   - Confirm the Baron folder has `common/` and `presets/`. If it doesn't, the aircraft isn't modular and this approach needs to change.
   - Note the exact folder name. If it isn't `asobo_baron_g58`, rename the `PackageSources` folder and update both paths in the package definition.
2. Commit the dump on its own as the baseline.
3. Replace `attached_objects.cfg` with the stock preset's copy, and copy any missing `[GENERAL]` / `[FLTSIM.0]` keys into `aircraft.cfg`.
4. Run `python tools/validate.py` and fix any errors.
5. Do the canary test (tuning log entry #0) to prove the preset layer merges.

## Edit / test loop

1. Edit `PackageSources/.../config/*.cfg` in VS Code.
2. Run `python tools/validate.py`.
3. In MSFS 2024 Dev Mode, open the project (**File > Open project...**) and click **Build All**.
4. Load **Baron G58 > Enhanced** and fly the test profile in `docs/tuning-log.md`.
5. Log the result, then commit one logical change per commit.

## Install without Dev Mode

After a build, copy `Packages/cessnadav-aircraft-baron-g58-enhanced/` into your MSFS 2024 Community folder. The builder generates `layout.json` and `manifest.json`.

## Ownership (two chats share this repo)

| Area | Files |
|---|---|
| Flight model | `config/flight_model.cfg` (including contact points, `[FLAPS.N]`), **except** `[FUEL]` / `[FUEL_SYSTEM]` |
| Systems | `config/engines.cfg`, `config/systems.cfg` (electrical, hydraulics), and the `[FUEL]` / `[FUEL_SYSTEM]` sections of `flight_model.cfg`, kept in a fenced block at the bottom of that file (proposal, see `docs/systems-notes.md`) |
| Shared | package definition, `aircraft.cfg`, README: rebase before editing |

MSFS 2024 is the primary target. MSFS 2020 compatibility isn't a goal for this package format (2020 has no modular presets).
