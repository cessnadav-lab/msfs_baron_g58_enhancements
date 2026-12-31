# Systems tuning log

> **2026-12-18: files moved.** The package is now our own preset: systems files are `PackageSources/SimObjects/Airplanes/asobo_baron_g58/presets/cessnadav/baron_g58_enhanced/config/engines.cfg` and `systems.cfg` (`[MODULAR_MERGE]` format, changed keys only), plus `[FUEL]`/`[FUEL_SYSTEM]` in that folder's `flight_model.cfg`. The attachment-level files are gone (they broke the stock Baron). Electrical lessons from the G36 (bus tie relays, cut-in relays, v2 solver behaviour): `msfs_bonanza_g36_enhancements` `docs/runup-electrical.md` and the project handoff.

Engines, props, fuel, electrical and the systems-owned sections of `flight_model.cfg`. Flight-model changes go in [`tuning-log.md`](tuning-log.md).

One row per change, newest at the bottom. "Old" is the inherited stock value unless an earlier row changed it (`python tools/effective.py <file>` lists it). "Target" is the POH/Continental value from [`reference/g58-reference-data.md`](reference/g58-reference-data.md), with its row ID.

| # | Date | File / section | Parameter | Old → New | Target (ref ID) | Reason (expected effect) | In-sim result | Keep? |
|---|---|---|---|---|---|---|---|---|
| S0 | | engines.cfg / — | (canary) | — | — | Prove the engines.cfg preset layer merges | | remove after |
| S-EP1 | 2026-12-30 | PackageSources/html_ui (new) | engine plugin build 1 | none → forked from the G36 plugin, build 12 | — | EGT/CHT per cylinder, plug fouling; priming watches only | `docs/engine-plugin.md`, first flight card | |
| S1 | 2026-12-30 | engines.cfg [PISTON_ENGINE] | volumetric efficiency; full-rich fuel/air | 0.85 → 0.93; 0.0942 → 0.090 | POH cruise and climb fuel flow | G36 values, as a better starting point. Predicted per side: about 27 GPH full rich at sea level; 17.1 rich / 14.5 lean at 6,000 ft, 2500 RPM | | |
| S2 | 2026-12-30 | engines.cfg [PISTON_ENGINE] | single_magneto_efficiency | unset (stock) → 0.945 | Mag drop 100 to 120 RPM at 1700 | Stock drop 30 RPM on both engines, clean plugs. The G36 gives about 110 with 0.945; the Baron may respond less. Too small: lower it | About 70 RPM per side | no |
| S2a | 2026-12-30 | engines.cfg [PISTON_ENGINE] | single_magneto_efficiency | 0.945 → 0.92 | Mag drop 100 to 120 RPM at 1700 | Fitted to 30 RPM (stock, assumed 0.97) and 70 RPM (0.945): predicts 100 to 125 | 100 RPM per side | yes, trimmed below |
| S2b | 2026-12-30 | engines.cfg [PISTON_ENGINE] | single_magneto_efficiency | 0.92 → 0.915 | Mag drop 100 to 120 RPM at 1700 | David: could go a little further. Predicts about 106 | | |
| S3 | 2026-12-30 | engines.cfg [DISABLED_CONTROLS] | DisableFuelValveControls | unset (encrypted) → 0 | Fuel valve commands work | The plugin's fuel valve command was ignored; it works in the G36, whose stock file has 0 | No effect: three-way fuel selectors, no valve. Removed in 0.2.6 | no |
| S-EP2 | 2026-12-30 | engine plugin build 2 | fuel pump | `GENERAL ENG FUEL PUMP ON` → cockpit switch plus fuel pressure | Priming counts fuel with the pump on | The simvar stays 0 in the G58 with the pump at 25 psi, so priming never counted | | |
| S-EP3 | 2026-12-30 | engine plugin build 3 | START.method | watch → valve | Cold engine needs a prime | Priming on, so it can be tested without the debugger | start card in `docs/engine-plugin.md` | FAIL: started unprimed and flooded | |
| S-EP4 | 2026-12-30 | engine plugin build 4 | hold-off, fuel flow gauge, MFD readout | — | Start card A to E | Second fuel shutoff command; pump flow shown for a stopped engine; temporary readout, since the debugger crashes the sim | Verdicts right, but both engines started | |
| S-EP5 | 2026-12-30 | engine plugin build 5 | START.method | valve → rpm | Start card A to E | The G58 ignores the fuel valve commands. RPM held at 200 while cranking, then a coast-down | PASS (stutters when the sim releases the starter) | yes |
| S-EP6 | 2026-12-30 | engine plugin build 6 | fouling | — | No fouling while a start is held off | Left engine showed three dead cylinders on the EGT bars after build 5; fuel/air reading now limited to 0.15, readout shows plugs and the highest reading | | |
| S-EP7 | 2026-12-30 | engine plugin build 7 | fouling | upper plugs 0.5 → 0.15; both plugs dead: no effect → rough on both magnetos | Dead cylinders are rare, and you feel them | Mag check timing barely changes (median 7 min cold, full rich, 700 RPM); a dead cylinder goes from about 17 to 56 min | | |
| S-EP8 | 2026-12-30 | engine plugin build 8 | THERMAL | chtInner 0.35 → 0.6, chtSecondsMax 360 → 240, egtPeak 1520 → 1475 | CHT follows power faster; hottest EGT peaks at 1520 F | David: CHT heats too slowly, EGT peaks at 1565 F. Model: taxi 200 F after 2.5 min (was 4.5), a minute into takeoff 389 F (was 339). Settled temperatures and cowl flap response unchanged. Next if climb and cruise still read low: k 0.445 → 0.50 (+27 F both) | | |
| S4 | 2026-12-31 | circuit-probe.js (temporary) | light circuits | — | Number, name and amps of each light circuit | Needed to put the G36's light loads in: landing 17 A, taxi 8.5, nav 3, strobe 3.5, beacon 1.6 (David). Overriding a guessed circuit number would replace some other circuit | | |

## Test profiles

Keep conditions identical between runs so results compare. Record OAT, field elevation, weight and fuel load each time. Use the stock Baron first to get the "before" numbers.

**Before any run:** walkaround items removed (engine plugs and covers). Engines that die on mag BOTH are the walkaround, not config.

| ID | Profile | Conditions | Record |
|---|---|---|---|
| T1 | Static run-up | Ground, ISA sea level, 1700 RPM, mags, prop cycle, feather check | RPM drop per mag, prop cycle response, oil P/T, ALT LOAD each side |
| T2 | Takeoff power | Full throttle, 2700 RPM, full rich, brakes held then roll | MAP, RPM, fuel flow per engine, EGT, CHT, time to stabilize |
| T3 | Climb | Cruise climb power per POH, 2500/25" (or POH climb setting), mixture per POH | Fuel flow, CHT trend over 5 min, oil temp |
| T4 | Cruise, rich of peak | 8,000 ft, 2500 RPM / 25" or full throttle, leaned to POH ROP target | TAS, fuel flow, EGT, CHT, % power if shown |
| T5 | Lean of peak | Same as T4, lean slowly through peak | Peak EGT fuel flow, FF and TAS at ~50°F LOP, roughness onset |
| T6 | Engine failure / feather | 5,000 ft, cut mixture on one engine, feather | Time to feather, windmill vs feathered RPM, yaw/drag change (hand to flight-model chat) |
| T7 | Fuel system | Crossfeed one engine from the opposite tank; run a tank to unusable | Crossfeed works per POH, engine stops at the POH unusable quantity |
| T8 | Electrical | One alternator off, full load; then battery only | Bus voltages, ALT LOAD split, what sheds, battery endurance |
| T9 | Gear / flaps timing | Gear up/down, flaps APPR and DN, stopwatch | Cycle times vs POH; VLO/VFE warnings (values go to flight-model chat) |
