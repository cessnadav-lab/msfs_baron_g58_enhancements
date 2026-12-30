# Baron G58 Enhancements (MSFS 2024)

A reworked flight model and systems for the stock MSFS 2024 Beechcraft Baron G58. It adds a separate variant, **Beechcraft Baron G58 Enhanced**; both stock variants stay untouched.

Status: **pre-release (0.x), in active tuning.** Flight model, engines and electrical are being calibrated against the POH and Textron data; see `docs/tuning-log.md` and `docs/systems-tuning-log.md`.

## Install

1. Download the latest `cessnadav-aircraft-baron-g58-enhanced-v*.zip` from **[Releases](https://github.com/cessnadav-lab/msfs_baron_g58_enhancements/releases)**.
2. Unzip it into your MSFS 2024 **Community** folder, so you get `Community/cessnadav-aircraft-baron-g58-enhanced/` with `manifest.json` inside.
3. Start the sim and pick **"Beechcraft Baron G58 Enhanced"** in the aircraft list. The stock "Beechcraft Baron G58" stays untouched.

**Recommended:** the [G1000 NXi enhancements](https://github.com/slavadon/msfs-g1000nxi-enhancements) plugin, for the Garmin-accurate G58 EIS (twin MAN/RPM dials, lean page, ALT Load) and CAS. Until those fixes are merged there, use the fork: [cessnadav-lab/msfs-g1000nxi-enhancements](https://github.com/cessnadav-lab/msfs-g1000nxi-enhancements/tree/G36_NXi_text), branch `G36_NXi_text`.

To remove it, delete that folder. Pre-release builds (0.x) are works in progress: reports are welcome (see [Contributing](CONTRIBUTING.md)).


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
PackageSources/html_ui/         engine plugin (docs/engine-plugin.md); tests/ holds its tests
tools/build.py                  build and install, one command
tools/build_package.py          Community package + release zip without Dev Mode (CI uses it)
```

## Edit / test loop

1. Edit the cfg files under `PackageSources/.../presets/cessnadav/baron_g58_enhanced/config/` in VS Code, or live in Dev Mode's SimObject Editor (Live Edition: save resyncs the sim and writes the repo file; some engine values need a flight restart).
2. Run `python tools/validate.py`.
3. `python tools/build.py --install`, then restart the sim.
4. Fly **Beechcraft Baron G58 Enhanced** and the stock **Beechcraft Baron G58** in the same session (no unmounting needed).
5. Log the result, then commit one logical change per commit.

## Build and install

```
python tools/build.py --install
```

Checks the cfgs, runs the engine plugin tests (skipped if Node.js isn't installed), builds `dist/package/cessnadav-aircraft-baron-g58-enhanced/`, and puts it in the Community folder. Restart the sim afterwards.

- It finds Community from the sim's `UserCfg.opt`. For another folder: `--community PATH`.
- It replaces only folders whose `manifest.json` says creator `cessnadav-lab`.
- **Don't Build and Mount in Dev Mode while the package is in Community:** the sim would have the mod twice.
- Packaging itself is `tools/build_package.py`, which also makes the release zip; CI uses it for every release.

## Areas

| Area | Files |
|---|---|
| Flight model | our preset's `flight_model.cfg` (including contact points, `[FLAPS.N]`), **except** `[FUEL]` / `[FUEL_SYSTEM]` |
| Systems | our preset's `engines.cfg`, `systems.cfg`, and `[FUEL]` / `[FUEL_SYSTEM]` in `flight_model.cfg` (see `docs/systems-notes.md`) |
| Engine plugin | `PackageSources/html_ui/`, `tests/` (see `docs/engine-plugin.md`) |
| Shared | package definition, `reference/stock-2024/vfs-tree.txt`, `tools/`, README |


MSFS 2024 only. MSFS 2020 has no modular aircraft and is out of scope for this package format.

## Contributing

Pilots with time in type, A&Ps and sim builders are very welcome: see [CONTRIBUTING.md](CONTRIBUTING.md) for the standards (every value needs a published basis, no third-party values, one logged change per commit) and the PR checklist. Handling and performance reports go in [Issues](../../issues/new/choose).

## License

[MIT](LICENSE). Microsoft Flight Simulator and Asobo's aircraft are not included and are needed separately.
