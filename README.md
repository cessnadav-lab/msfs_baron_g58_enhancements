# Baron G58 Enhancements (MSFS 2024)

A reworked flight model and systems for the stock MSFS 2024 Beechcraft Baron G58. It adds a separate variant, **Beechcraft Baron G58 Enhanced**; both stock variants stay untouched.

Status: **scaffold, second attempt.** No tuning yet. The first build is canary #0c (`docs/tuning-log.md`).

## How it hooks in

**Our own preset** (2026-12-18; the same design works on the G36 Bonanza): `presets/cessnadav/baron_g58_enhanced/config/`, shown in the aircraft list as **"Beechcraft Baron G58 Enhanced"**. Its cfgs hold `[MODULAR_MERGE] auto = true` plus only the changed keys; the preset merges last, so our keys override the (encrypted) common files. Both stock variants stay untouched: fly the stock "Beechcraft Baron G58" as the control in the same session.

The stock cfgs are encrypted, so there's no baseline to read or diff. `attached_objects.cfg` (which attaches the airframe and cockpit) is reconstructed from the G36's pattern: verify its model file names before the first build (`docs/tuning-log.md`, canary #0c).

Earlier attempts and why they failed (attachment-level cfgs: no effect, and stubs that broke the stock aircraft) are in [`docs/msfs2024-modding-notes.md`](docs/msfs2024-modding-notes.md).

## Layout

```
msfs_baron_g58_enhancements.xml          Dev Mode project file (open this in the sim)
PackageDefinitions/
  cessnadav-aircraft-baron-g58-enhanced.xml   ModularSimObject, PackageOrderHint SIMOBJECTS_PATCH
PackageSources/SimObjects/Airplanes/asobo_baron_g58/presets/cessnadav/baron_g58_enhanced/config/
  aircraft.cfg            variant title + plain ui names
  attached_objects.cfg    exterior + interior attachments (reconstructed; verify names)
  flight_model.cfg        flight-model chat ([FUEL]/[FUEL_SYSTEM]: systems chat)
  engines.cfg, systems.cfg  systems chat
  ai, cameras, cockpit, gameplay, reference_points .cfg   [MODULAR_MERGE] stubs
reference/stock-2024/vfs-tree.txt   stock file NAMES (contents encrypted); never shadow them
docs/tuning-log.md              flight model changes + canary #0c + pitch test protocol
docs/systems-tuning-log.md      systems changes + test profiles
docs/msfs2024-modding-notes.md  mechanism history, gotchas, open questions
tools/validate.py               lint: only our preset (or a new common/panel.<name>/), never stock paths
```

## Edit / test loop

1. Edit the cfg files under `PackageSources/.../presets/cessnadav/baron_g58_enhanced/config/` in VS Code, or live in Dev Mode's SimObject Editor (Live Edition: save resyncs the sim and writes the repo file; some engine values need a flight restart).
2. Run `python tools/validate.py`.
3. In MSFS 2024 Dev Mode, choose **File > Open Project...** and pick `msfs_baron_g58_enhancements.xml`. In the Project Editor, right-click the package and choose **Build and Mount** (from the main menu, not in flight).
4. Fly **Beechcraft Baron G58 Enhanced** and the stock **Beechcraft Baron G58** in the same session (no unmounting needed).
6. Log the result, then commit one logical change per commit.

## Install without Dev Mode

After a build, copy `Packages/cessnadav-aircraft-baron-g58-enhanced/` into your MSFS 2024 Community folder. The builder generates `layout.json` and `manifest.json`.

## Ownership (two chats share this repo)

| Area | Files |
|---|---|
| Flight model | our preset's `flight_model.cfg` (including contact points, `[FLAPS.N]`), **except** `[FUEL]` / `[FUEL_SYSTEM]` |
| Systems | our preset's `engines.cfg`, `systems.cfg`, and `[FUEL]` / `[FUEL_SYSTEM]` in `flight_model.cfg` (see `docs/systems-notes.md`) |
| Shared | package definition, `reference/stock-2024/vfs-tree.txt`, `tools/validate.py`, README: rebase before editing |


MSFS 2024 only. MSFS 2020 has no modular aircraft and is out of scope for this package format.
