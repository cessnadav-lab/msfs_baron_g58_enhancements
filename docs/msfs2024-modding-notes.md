# MSFS 2024: how this package changes the stock Baron

## The constraint

The stock 2024 Baron (`SimObjects\Airplanes\asobo_baron_g58`) is a modular aircraft with **encrypted** cfg files. In the VFS projector the names are visible (see `reference/stock-2024/vfs-tree.txt`), but the contents of `flight_model.cfg`, `engines.cfg`, `systems.cfg`, `aircraft.cfg` and the presets' `attached_objects.cfg` can't be read. Any community file at the same path **replaces** the stock file in the VFS, so a patch must never sit at the path of an encrypted file: it would discard content we can't see.

## Mechanism: attachment patch (current)

Modular aircraft merge their configuration in this order: **common, then attachments (in attach order), then preset**. Files that are *added* to an attachment folder that the stock presets already attach get merged in at the attachment level.

`attachments\asobo\function_exterior_baron\config\` ships with only `attached_objects.cfg`. So this package adds:

```
SimObjects\Airplanes\asobo_baron_g58\attachments\asobo\function_exterior_baron\config\
    flight_model.cfg   flight-model chat (fenced [FUEL]/[FUEL_SYSTEM] block: systems chat)
    engines.cfg        systems chat
    systems.cfg        systems chat
```

Format, per Asobo's `DA62_Mod` sample: bare sections with only the changed keys, and **no** `[MODULAR_MERGE]` header.

Consequences:
- It's an **in-place overwrite** of both stock variants (standard and private charter). There's no extra variant in the selector. To compare with stock, unmount the package (Project Editor) or remove it from Community.
- Our keys override `common`. Keys that the stock **preset** cfg also sets override **us**, because the preset merges last. A change with no in-sim effect most likely means the preset sets that key.
- Nothing stock is replaced, so the package can't silently delete stations, drag bodies, the fuel system and so on.

### Package definition (from `DA62_Mod`)
- `ModularSimObject` asset group (`Type Version="1"`), `AssetDir`/`OutputDir` = `SimObjects\Airplanes\asobo_baron_g58\`, no `common` folder in the package.
- `<PackageOrderHint>SIMOBJECTS_PATCH</PackageOrderHint>`, so the package mounts after the stock aircraft.

## Alternatives considered

| Route | Why not (for now) |
|---|---|
| New preset + new patch attachment (exactly what `DA62_Mod` does) | The new preset's `attached_objects.cfg` must re-list the stock preset's attachments, and the Baron's is encrypted. We'd have to rebuild it from folder names and guess aliases. Also, a new preset doesn't inherit the stock preset's `flight_model.cfg` (in the DA62 that file holds payload stations and fuselage drag bodies). **Fallback** if a key we need is set by the stock preset and won't yield to the attachment. |
| File in the stock preset's `config\` (e.g. `presets\asobo\baron_g58\config\flight_model.cfg`) | Shadows the encrypted preset file. If the VFS replaces it (standard behaviour), whatever Asobo put there is lost, unseen. |
| Full-file VFS override of `common\config\flight_model.cfg` | Replaces the whole flight model with one written blind. |
| A fresh "Enhanced" preset with only cfg overrides (the original scaffold) | Without its own `attached_objects.cfg` it loads no airframe attachments. Dropped. |

## 2026-12-18: own-preset approach (second attempt), from the G36 Bonanza
The G36 (`msfs_bonanza_g36_enhancements`) proved, in sim: (1) a package file at a stock path doesn't take effect (VFS keeps Asobo's); (2) **our own preset** with a unique `aircraft.cfg` title, the stock `attached_objects.cfg`, and `[MODULAR_MERGE]` cfgs with only changed keys **merges over common** (weight canary, then systems.cfg key by key); (3) `ui_*` names must be plain strings; (4) `panel = "<name>"` in our `aircraft.cfg` selects a new `common/panel.<name>/` (the G1000 v2 instrument ids are `AS1000_PFD_1` / `AS1000_MFD_3`, not stock panel.xml's names); (5) Dev Mode SimObject Editor Live Edition writes straight into the repo file.
The Baron's blocker in December was the encrypted stock `attached_objects.cfg`. The G36's version shows it only attaches `Function_Exterior_*` and `Function_Interior_*` (they attach the part_* attachments), so ours is reconstructed. Open: the exact model file names; whether the stock preset cfgs are only generated stubs (check sizes). Canary #0c in `docs/tuning-log.md`.

## What the DA62 SDK sample shows about Asobo's layering (reference)

Asobo's DA62 sample (`MSFS 2024 SDK\Samples\DevmodeProjects\SimObjects\Aircraft\DA62`) is a full, unencrypted 2024 modular twin:
- `common\config\flight_model.cfg` (126 bytes): only `reference_datum_position`.
- `presets\asobo\DA62_Passengers\config\flight_model.cfg` (2.5 KB): `[MODULAR_MERGE]`, payload `station_load.N`, and `OBJ_EA1_FUSELAGE.N` drag bodies.
- `attachments\asobo\Function_Exterior\config\flight_model.cfg` (23 KB): the real flight model (geometry, aerodynamics, flight tuning, contact points, flaps), plus `engines.cfg` and `systems.cfg`.
- `attachments\asobo\Function_Interior\config\flight_model.cfg`: `[FUEL_SYSTEM]`.

The Baron differs: `function_exterior_baron` has **no** `flight_model.cfg`, so its flight model is in the encrypted `common` and/or preset files.

## Build and test loop

1. Edit the cfg files under `PackageSources\...\function_exterior_baron\config\` (VS Code).
2. `python tools/validate.py`
3. MSFS 2024 Dev Mode: **File > Open Project...** and pick `msfs_baron_g58_enhancements.xml`, then in the Project Editor right-click the package and choose **Build and Mount** (do it from the main menu, not in flight).
4. Load the stock Baron G58 and fly the relevant test from `docs/tuning-log.md`.
5. To compare with stock: unmount the package (or remove it from Community) and repeat.

For a no-Dev-Mode install, copy the built `Packages\cessnadav-aircraft-baron-g58-enhanced` into Community. The builder writes `layout.json` and `manifest.json`.

## Rules and gotchas
- Never add a file at a path listed in `reference/stock-2024/vfs-tree.txt` (the validator enforces this). Catalogue a folder's stock files before patching into it.
- `reference_datum_position` belongs to common; never patch it.
- Hash-map style keys (`point.N`, `station_load.N`, `Tank.N`) are one key per line. Overriding one field means restating the whole line, and we can't see the stock line. Measure before touching them.
- `pitch_moment_pitch_damping` is legacy only. In the modern FM, pitch damping comes from the surface simulation (tail geometry, `htail_incidence`, inertia) and `pitch_stability`.
- Walkaround state: engine plugs or covers still installed make the engines die on start. Check that before blaming config.
- The stock Baron's numbers are often wrong. Use POH/AFM data as the source of truth.

## Open questions (resolve in-sim)
- [ ] **Canary #0a/#0b:** does the attachment patch merge at all? (See `docs/tuning-log.md`.)
- [ ] Which keys does the stock **preset** `flight_model.cfg` set (and therefore pin)? Found one at a time: a change with no effect.
- [ ] Is the stock Baron on the modern FM? That decides which pitch knobs are live.
- [ ] How to change the nose gear steering angle (field 7 of an encrypted `point.N`) without restating an unknown line.
- [ ] Where the elevator input curve lives: `elevator_elasticity_table` in the cfg, the user's sensitivity profile, or both.
