# MSFS 2024: how this package changes the stock Baron

## Mechanism chosen: modular variant (preset layer)

MSFS 2024 aircraft are modular: a `common/` base plus `presets/<company>/<preset>/` variants and `attachments/`. This package adds one more preset under the stock Baron's own folder:

```
SimObjects/Airplanes/asobo_baron_g58/presets/cessnadav/baron_g58_enhanced/
```

Its cfg files start with `[MODULAR_MERGE] auto = true` and hold only the keys that change. Everything else comes from the stock `common/config`. The result is a separate **"Enhanced"** variant in the aircraft selector, next to the unmodified stock Baron, so the two can be flown back to back.

This is the same pattern as the SDK's own `DA62_Mod` sample and open-source mods such as Sal1800's AgNav mod (presets under `asobo_at802`, `asobo_h125` and others).

### Rejected alternative: VFS file override
Copy the stock path exactly into a Community package and replace the whole file. It works (Community files take precedence in the VFS), but:
- it replaces stock, so there's no side-by-side comparison;
- 2024 load order is disputed (some reports say `aaa_` packages win, others say `zzz_`);
- a full copy hides stock fixes that arrive with sim updates.

Keep it as a fallback if some section turns out not to merge from a preset.

## Build and test loop

1. Edit cfg files in `PackageSources/...` (VS Code).
2. In MSFS 2024 Dev Mode: **File > Open project...** and pick `msfs_baron_g58_enhancements.xml`, then **Build All** in the Project Editor. The build mounts the package.
3. Load **Baron G58 > Enhanced** from the aircraft selector.
4. For distribution or a no-Dev-Mode install, copy the built `Packages/cessnadav-aircraft-baron-g58-enhanced` folder into Community. The builder writes `layout.json` and `manifest.json`, so there's no hand-maintained layout file and no size-mismatch problem.

## Rules and gotchas
- `reference_datum_position` must stay in common. Presets must not change it (SDK).
- Contact-point indices can change during merging, so refer to points by name.
- `pitch_moment_pitch_damping` is legacy only. Under the modern FM, pitch damping comes from the surface simulation (horizontal tail geometry, `htail_incidence`, inertia) and `pitch_stability`.
- Walkaround state: if engines die on start, check that the engine plugs or covers are removed before blaming config.
- The sim's stock Baron numbers are often wrong. Use POH/AFM data as the source of truth.

## Open questions (resolve in-sim)
- [ ] **Blocking:** is the 2024 Baron modular, i.e. does its VFS folder have `common/` and `presets/`? If it's a monolithic 2020-style SimObject, the preset approach doesn't apply and we switch to the VFS override.
- [ ] Exact VFS folder name of the 2024 Baron (assumed `asobo_baron_g58`).
- [ ] Does `[MODULAR_MERGE] auto = true` merge per key (preset key overrides one common key) or per section? Canary test, log entry #0.
- [ ] How to override a single `[CONTACT_POINTS] point.N` (nose gear steering angle) from a preset.
- [ ] Is the stock Baron on the modern FM (`modern_fm_only`)? It decides which pitch knobs are live.
- [ ] Where is the elevator input curve: the cfg (`elevator_elasticity_table` scales deflection with dynamic pressure), the user's control sensitivity profile, or both?
- [ ] Do the 2024 VFS dumps of a Standard-edition Baron include a readable `flight_model.cfg`? (Forum reports say yes for Standard-edition aircraft.)
