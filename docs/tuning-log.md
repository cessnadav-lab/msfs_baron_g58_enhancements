# Flight model tuning log

One row per change, newest at the bottom. The stock cfg values can't be read (they're encrypted), so **"Old" is the measured stock behaviour**, or the value from an earlier row of this log. Keep the reason in stability-and-control terms (what you expect to move: static margin, short-period frequency or damping, control power, stick force per g), so a later in-sim result can confirm or refute it. "No effect" is a result too: it usually means the stock preset sets that key and pins it.

## Canary #0a/#0b (Dec 2026, attachment patch): FAILED
The attachment-level `flight_model.cfg` (empty_weight 6000, parasite_drag_scalar 2) had no effect, and comments-only attachment `engines.cfg`/`systems.cfg` broke the stock aircraft. Superseded by our own preset (below).

## Canary #0c (2026-12-18): our own preset "Beechcraft Baron G58 Enhanced"
Same mechanism that works on the G36 Bonanza (`msfs_bonanza_g36_enhancements`, branch `preset-variant`): `presets/cessnadav/baron_g58_enhanced/config/` with a unique `aircraft.cfg`, an `attached_objects.cfg` (reconstructed: the stock one is encrypted), `[MODULAR_MERGE]` stubs, and `empty_weight = 5000` in `flight_model.cfg`. Nothing stock is touched.

**Before the first build:** with the VFS projector on, check the model file names in `attachments/asobo/function_exterior_baron/model/` and `function_interior_baron/model/`, and fix `attachment_file` in our `attached_objects.cfg` if they aren't `Baron_EXTERIOR.xml` / `Baron_INTERIOR.xml`. While there, note the **sizes** of the stock preset cfgs (`presets/asobo/baron_g58/config/*.cfg`): ~50–200 bytes means Asobo's generated `[MODULAR_MERGE]` stubs (as on the G36), so our preset loses nothing by replacing that layer. Much larger means the stock preset holds real content our preset would drop.

Build and Mount, then in the same session:

| Check | Enhanced | Stock "Beechcraft Baron G58" |
|---|---|---|
| Appears in the aircraft list with exterior, cockpit and a livery | **yes** | yes |
| EFB empty weight | **5000** | stock value (note it) |
| Payload stations, fuel tanks (EFB) | same as stock | — |
| Avionics master, fuel cutoffs, engine start, both engines run | normal | normal |
| Cruise at 25"/2500, 6,000 ft: IAS | same as stock (± weight effect) | note it |

| Result | Means |
|---|---|
| All normal and 5000 shown | The preset merges over the encrypted common: tuning is possible. Remove the canary; next, measure stock with the FDR (G36 repo `tools/fdr/`). |
| No model / no cockpit | Wrong `attachment_file` names (see above). |
| 5000 shown but something else changed vs stock (stations, tanks, avionics, FM) | The stock preset layer held real content that our preset dropped. Report what changed. |
| Stock weight shown | The preset isn't merging. Check the VFS projector for our files, as on the G36 (canary #0 there). |

**Result 2026-12-18: PASSED.** "Beechcraft Baron G58 Enhanced" appears with exterior and cockpit (reconstructed attached_objects.cfg names correct), EFB empty weight 5000, seats and cargo stations present. The preset merges over the encrypted common.
**Live editing is disabled** for this aircraft: the Dev Mode SimObject Editor shows all zeros (not even our values) and warns that live editing is disabled (encrypted stock). Tuning is build-and-fly: edit, Build and Mount, measure (FDR: G36 repo `tools/fdr/`).
Still to compare against stock: fuel tanks, avionics master, fuel cutoffs, engine start, cruise IAS. Remove the canary line once done.

## Test protocol for pitch changes (keep it the same so results compare)
- Same weight and CG loadout each time (record it), same altitude and IAS, trimmed hands-off.
- Doublet or step on the elevator, then note overshoot, number of oscillations to settle, and the period.
- Fly the same test, at the same conditions, in the reference aircraft (Black Square Baron in MSFS, REP Baron in X-Plane 12) to get target values.
- In VR, note subjectively how the airplane feels to fly by hand on the ILS.

| # | Date | File / section | Parameter | Old (stock behaviour or prior value) → New | Reason (expected effect) | In-sim result | Keep? |
|---|---|---|---|---|---|---|---|
| 0a | | flight_model.cfg / WEIGHT_AND_BALANCE | empty_weight | ? → 6000 | Canary: prove the attachment patch merges (ground check) | | delete |
| 0b | | flight_model.cfg / FLIGHT_TUNING | parasite_drag_scalar | ? → 2 | Canary: prove it merges in flight | | delete |
| 0c | 2026-12-18 | flight_model.cfg / WEIGHT_AND_BALANCE (own preset) | empty_weight | ? → 5000 | Canary: own preset merges | **Passed** (see above) | removed 2026-12-21 |
| 1 | 2026-12-21 | flight_model.cfg (Groups A, B, D) + engines.cfg | inertia, stability/control, steering schedule; IO-550-C specs; McCauley prop specs; G36 fuel/power/EGT calibration | stock → G36-derived baseline (values and basis: docs/sources.md) | Start from the levers proven on the G36 Bonanza Enhanced; each group can be commented out to return to stock | | |
