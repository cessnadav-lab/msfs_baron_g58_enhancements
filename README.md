# Baron G58 Enhancements (MSFS 2024)

A reworked flight model and systems for the stock MSFS 2024 Beechcraft Baron G58. It patches the stock aircraft **in place**: both stock variants (standard and private charter) get the changes, and nothing else is added to the aircraft selector.

Status: **PARKED (2026-12-09).** The stock Baron's cfg files are encrypted, and no patch route has been proven yet (see "Where it stopped" in [`docs/msfs2024-modding-notes.md`](docs/msfs2024-modding-notes.md)). The process is being proven out on the unencrypted 2024 G36 Bonanza first, in a separate repo. Pick this up again with what that work teaches, or if the Baron's files become readable.

## How it hooks in

The stock Baron's cfg files are encrypted, so there's no baseline to read or diff against. The package doesn't replace any stock file. It **adds** cfg files to a stock attachment folder that has none (`attachments/asobo/function_exterior_baron/config/`), and the sim merges them over the base aircraft. The files list only the keys that change. The mechanism follows Asobo's `DA62_Mod` SDK sample. Background, alternatives and open questions are in [`docs/msfs2024-modding-notes.md`](docs/msfs2024-modding-notes.md).

## Layout

```
msfs_baron_g58_enhancements.xml          Dev Mode project file (open this in the sim)
PackageDefinitions/
  cessnadav-aircraft-baron-g58-enhanced.xml   ModularSimObject, PackageOrderHint SIMOBJECTS_PATCH
  cessnadav-aircraft-baron-g58-enhanced/ContentInfo/thumbnail.jpg
PackageSources/SimObjects/Airplanes/asobo_baron_g58/
  attachments/asobo/function_exterior_baron/config/
    flight_model.cfg            flight-model chat (fenced [FUEL]/[FUEL_SYSTEM] block: systems chat)
                                (NO systems.cfg / engines.cfg here: even empty ones break the stock systems)
reference/stock-2024/vfs-tree.txt   stock file NAMES (contents encrypted); the validator's do-not-shadow list
docs/tuning-log.md              flight model changes + canary and pitch test protocol
docs/systems-tuning-log.md      systems changes + test profiles (run-up, takeoff FF, LOP, feather, electrical)
docs/msfs2024-modding-notes.md  mechanism, build loop, gotchas, open questions
docs/systems-notes.md           which cfg section holds which system, ownership, systems open questions
docs/reference/g58-reference-data.md   POH / Continental targets, each with a source
tools/validate.py               lint: never shadow a stock file, never patch common/, cfg syntax
tools/effective.py              (systems chat) written for a stock baseline that can't exist; needs rework
```

## Edit / test loop

1. Edit the cfg files under `PackageSources/.../function_exterior_baron/config/` in VS Code.
2. Run `python tools/validate.py`.
3. In MSFS 2024 Dev Mode, choose **File > Open Project...** and pick `msfs_baron_g58_enhancements.xml`. In the Project Editor, right-click the package and choose **Build and Mount** (from the main menu, not in flight).
4. Load the stock **Baron G58** and fly the test in `docs/tuning-log.md`.
5. To compare with stock, unmount the package (or remove it from Community) and fly the same test.
6. Log the result, then commit one logical change per commit.

## Install without Dev Mode

After a build, copy `Packages/cessnadav-aircraft-baron-g58-enhanced/` into your MSFS 2024 Community folder. The builder generates `layout.json` and `manifest.json`.

## Ownership (two chats share this repo)

| Area | Files |
|---|---|
| Flight model | `function_exterior_baron/config/flight_model.cfg` (including contact points, `[FLAPS.N]`), **except** `[FUEL]` / `[FUEL_SYSTEM]` |
| Systems | the `[FUEL]` / `[FUEL_SYSTEM]` block fenced at the bottom of `flight_model.cfg`; where engines/systems changes can live is an open question (attachment-level `systems.cfg` breaks stock, see modding notes) |
| Shared | package definition, `reference/stock-2024/vfs-tree.txt`, `tools/validate.py`, README: rebase before editing |

To patch into another stock folder (e.g. `function_interior_baron/config/`), first add that folder's stock file list to `vfs-tree.txt`. The validator refuses uncatalogued folders.

MSFS 2024 only. MSFS 2020 has no modular aircraft and is out of scope for this package format.
