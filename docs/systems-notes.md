# Systems modeling notes (engines, fuel, electrical, props, gear)

> **2026-12-18: files moved.** The package is now our own preset: systems files are `PackageSources/SimObjects/Airplanes/asobo_baron_g58/presets/cessnadav/baron_g58_enhanced/config/engines.cfg` and `systems.cfg` (`[MODULAR_MERGE]` format, changed keys only), plus `[FUEL]`/`[FUEL_SYSTEM]` in that folder's `flight_model.cfg`. The attachment-level files are gone (they broke the stock Baron). Electrical lessons from the G36 (bus tie relays, cut-in relays, v2 solver behaviour): `msfs_bonanza_g36_enhancements` `docs/runup-electrical.md` and the project handoff.

Companion to [`msfs2024-modding-notes.md`](msfs2024-modding-notes.md), which covers the preset mechanism and the build loop. This file covers where each system lives in the cfg files, who owns what, and the systems-specific open questions.

**Source of truth:** the G58 POH/AFM and Continental IO-550-C data, collected in [`reference/g58-reference-data.md`](reference/g58-reference-data.md). The sim's stock Baron numbers are only the starting point.

## Where each system lives

The split isn't one file per system. The modern fuel system is in `flight_model.cfg`, and the gear and flap systems are partly there too.

| System | File | Section(s) | Owner |
|---|---|---|---|
| Piston engine: power, friction, oil, CHT/EGT behaviour | `engines.cfg` | `[GENERAL]`, `[PISTON_ENGINE]` | systems |
| Propeller: governor, feather, sync, beta/blade angles | `engines.cfg` | `[PROPELLER]` | systems |
| Engine power/torque tables (if the 2024 Baron uses them) | `engines.cfg` | tables in `[PISTON_ENGINE]` / `[PROPELLER]` | systems |
| Fuel: tanks, lines, valves, pumps, crossfeed, usable/unusable | **`flight_model.cfg`** | `[FUEL_SYSTEM]` (modern) / `[FUEL]` (legacy; only `fuel_type` still matters) | **systems** |
| Electrical: buses, alternators, batteries, circuits, breakers | `systems.cfg` | `[ELECTRICAL]` (modular electrical system) | systems |
| Hydraulics (brakes) | `systems.cfg` | `[HYDRAULIC_SYSTEM]` if present | systems |
| Gear retract/extend times, gear warning | `flight_model.cfg` | `[CONTACT_POINTS]` (gear system/timing keys) | flight model (systems proposes values) |
| Flap extension times and positions | `flight_model.cfg` | `[FLAPS.N]` | flight model (systems proposes values) |
| Trim rates | `flight_model.cfg` | `[CONTROL_SYSTEM]` / `[FLIGHT_TUNING]` | flight model |
| Gauge arcs/limits the sim uses for warnings | `cockpit.cfg` / panel EIS config | — | out of scope (EIS plugin owns the display) |

**Proposed rule for `flight_model.cfg`:** ownership is per **section**. The systems chat edits only `[FUEL]` and `[FUEL_SYSTEM]`, kept together in one clearly fenced block at the bottom of the preset file:

```ini
; ===== SYSTEMS-OWNED: [FUEL] / [FUEL_SYSTEM] (systems chat) =====
...
; ===== END SYSTEMS-OWNED =====
```

That keeps rebases between the two branches to a trivial append conflict at worst. Needs a thumbs-up from the flight-model side before the first fuel change.

## Engine/prop model knobs worth knowing (to verify against the stock dump)

These are the levers the tuning will most likely use. The names are from memory of the SDK and may be off: confirm each one exists in the stock file before overriding it (`tools/validate.py` warns on unknown keys).

- Power: `displacement`, `compression_ratio`, power and friction scalars, `max_design_mp`, `min_design_mp`.
- Fuel flow: `fuel_flow_scalar`, best-power and best-economy mixture ratios, `fuel_air_auto_mixture`.
- Temperatures: `egt_peak_temperature`, `egt_tuning_constant`, `cht_*` / cooling constants, `oil_temp_*`, `oil_press_*`, `radiator_temperature` (not used on air-cooled, ignore).
- Propeller: governor min/max RPM keys, `prop_feathering_available`, `prop_feathered_blade_angle`, `prop_reverse_available` (must be 0), `prop_sync_available`, `prop_deice_available`, `prop_tc` (governor time constant), `prop_beta_*`.
- Fuel system: `Tank.N` capacity / `UnusableCapacity`, `Line.N`, `Valve.N` (crossfeed), `Pump.N` (engine-driven + aux/boost), `Engine.N` feed lines.
- Electrical: `Battery.N`, `Alternator.N` (rated amps, RPM to come online), `Bus.N`, `BusConnection.N`, `Circuit.N` loads.

## Systems workflow

1. **Baseline first.** The dump in `reference/stock-2024/` (see its README) must include `common/config/engines.cfg`, `systems.cfg`, `flight_model.cfg` and the stock preset's copies. Nothing gets tuned before that commit exists.
2. **Measure before changing.** For each issue, fly the matching test profile in [`systems-tuning-log.md`](systems-tuning-log.md) on the **stock** Baron and the Enhanced variant, and record sim readouts next to the POH target.
3. **One change per commit**, logged in the systems tuning log with old → new and the expected effect.
4. `python tools/effective.py engines.cfg` shows each override next to the stock value it replaces (fills the "Old" column).
5. `python tools/validate.py` before every build.

## Open questions (systems)

- [ ] Does the 2024 Baron use the modern `[FUEL_SYSTEM]` or legacy `[FUEL]`? (Look in the stock `flight_model.cfg`.)
- [ ] Do hash-map keys such as `Tank.1 = Name:LeftMain #Capacity:...` merge per key from a preset? Presumably yes (each `Tank.N` is its own key), but overriding one field means restating the **whole** line. Verify with a canary (e.g. change `UnusableCapacity` on one tank and read it in the fuel page).
- [ ] Does the modular electrical system merge from a preset, or does a partial `[ELECTRICAL]` drop the other circuits? Canary before any electrical work.
- [ ] Is the Baron's electrical system modular (`[ELECTRICAL]` with `Bus.N` / `Circuit.N`) or legacy?
- [ ] Which stock engine values are behind the EIS disagreements (RPM, fuel flow, fuel quantity, MAP)? See the "Leads" section of the reference data.
- [ ] Is any engine behaviour in WASM/JS (e.g. a custom fuel-flow or CHT model) instead of cfg? If so, it can't be changed from cfg.
