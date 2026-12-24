# Contributing to `msfs_baron_g58_enhancements`

Help from people who know the Baron G58 is very welcome: pilots with time in type, A&Ps, and sim
builders. All changes to `main` go through a **Pull Request**, the automated **`validate`** check,
and review by the maintainer.

You don't need to write cfg changes to help. A good **handling or performance report** (an issue,
with what you flew and what the real airplane does) is just as useful.

## Quick start

1. **Fork and clone**, then branch:
   ```bash
   git clone https://github.com/<your-username>/msfs_baron_g58_enhancements.git
   cd msfs_baron_g58_enhancements
   git checkout -b tune/short-description
   ```
2. **Edit** the cfg files under
   `PackageSources/SimObjects/Airplanes/.../presets/cessnadav/baron_g58_enhanced/config/`. Only the keys
   that change go in; everything else comes from the stock aircraft.
3. **Check and build** (Python 3.10+, nothing to install):
   ```bash
   python tools/validate.py
   python tools/build_package.py
   ```
4. **Test in MSFS 2024.** Either open `msfs_baron_g58_enhancements.xml` in Dev Mode and **Build and Mount**, or copy
   `dist/package/cessnadav-aircraft-baron-g58-enhanced/` into your Community folder and restart the sim. Fly **"Beechcraft Baron G58 Enhanced"** and the
   stock **"Beechcraft Baron G58"** through the same test in the same session.
5. **Log it, commit, push, and open a Pull Request** to `main`. Fill in the PR checklist, including
   the basis for every value you changed.

## Engineering standards

### Patch, don't replace
- The package is **our own preset** that merges over Asobo's aircraft. Both stock variants stay
  untouched, so the stock airplane is always available as the control.
- Never put a file in a stock folder, never patch `common/` (except a new `common/panel.<name>/`),
  and never set `reference_datum_position`. Every cfg except `aircraft.cfg` and `attached_objects.cfg`
  keeps `[MODULAR_MERGE] auto = true`. `tools/validate.py` enforces all of this.
- Hash-map keys (`point.N`, `station_load.N`, electrical `bus.N` and so on) are one key per line:
  restate the **whole** stock line with your change.
- MSFS 2024 only. MSFS 2020 has no modular aircraft.

### Every value needs a basis
The real airplane is the reference, never another sim's numbers. Each changed value needs one of:
- a **published figure**: POH/AFM, Textron Specification & Description, TCDS, Continental or
  Hartzell data, the Garmin G1000 NXi guides (cite document and page; add new documents to
  `docs/sources.md`);
- a **calibration** against a published figure, with the test you flew and the result (for
  example: `parasite_drag_scalar` adjusted until KTAS at 6,000 ft / 25" / 2,500 rpm matches the POH
  within 3 %);
- or, for handling that no document pins down, **feel**: say so, describe the test, and keep it
  inside what the published numbers allow.

The stock Baron cfg files are encrypted, so there is no stock baseline to diff: "Old" in the logs is the measured stock behaviour or an earlier row.

### Third-party material stays out
- **No values or files from other add-ons**: Black Square or any other payware, and not the GPL
  G36 Improvement Project. Flying them side by side as a feel benchmark is fine; copying or deriving
  their numbers is not.
- **No Asobo stock files** in the repo as reference copies. Quote individual stock values where you
  need them (the "Old" column of a log). If the package itself has to ship a modified stock file (a
  `panel.xml` in a new `common/panel.<name>/`), change only what's needed and comment each change.
  Keep any third-party material in the git-ignored `local/` folder.

### One logical change per commit, logged
- Each change gets a row in `docs/tuning-log.md` (flight model) or `docs/systems-tuning-log.md` (engines, systems, fuel): **key, old -> new, the reason** (in stability-and-control or
  engine terms: what you expect to move), and the **in-sim result**. "No effect" is a result too.
- Don't bump the package version; the maintainer does that at release.

### Measure where you can
The flight-data tools (recorder, analyzer, static-margin trim sweep, power monitor) live in the Bonanza repo, [`msfs_bonanza_g36_enhancements/tools/fdr`](https://github.com/cessnadav-lab/msfs_bonanza_g36_enhancements/tree/main/tools/fdr); they are aircraft-agnostic. A doublet, trim sweep or power snapshot turns "feels bobbly" into a number someone else can
check. Attach the report text to the PR when you have one.

## Releases (maintainer)

1. Bump `Version` in `PackageDefinitions/cessnadav-aircraft-baron-g58-enhanced.xml` (the only place the version lives).
2. Commit, then tag and push: `git tag v0.2.0 && git push origin v0.2.0`.
3. The **release** workflow validates, builds the package with the same version, and publishes a
   GitHub Release with `cessnadav-aircraft-baron-g58-enhanced-v0.2.0.zip`. Versions below 1.0 are marked as pre-releases.

Every push and PR also uploads the built package as a workflow artifact, so testers can try a
change before it's released.

## Package file rules (for reference)
- `layout.json`: UTF-8 **without** a BOM, exact file sizes. `manifest.json`: pure ASCII.
- `tools/build_package.py` writes both the way the MSFS builder does, and its output matches a Dev
  Mode build byte for byte for this package's files. Don't commit `Packages/` or `dist/`.
