# Engine plugin (Baron G58)

Engine behaviour the sim lacks: EGT and CHT for each of the 12 cylinders, spark plug fouling, and (watching only for now) priming, flooding and vapor lock. It runs inside the G1000 NXi and ships in this package (`PackageSources/html_ui/`).

Forked on 2026-12-30 from the G36 plugin (`msfs_bonanza_g36_enhancements`, build 12), where the model is described: that repo's `docs/engine-plugin.md`. It reads no aircraft file, so the encrypted G58 is no obstacle. It only runs on "Beechcraft Baron G58 Enhanced"; the stock Baron is the control.

**Status: build 2. First tests in the Baron 2026-12-30: gauges, temperatures and fouling work.** Tuning is still the G36's.

- One copy of the file handles both engines. Each keeps its own temperatures, 12 plugs, prime and vapor.
- The MFD calculates; the PFD only shows. If the MFD's numbers stop for 5 seconds, the gauges go back to the sim's own.
- Safe next to the G36 package: different file names, its own load-once flag, and only the copy for the airplane you're flying does anything. That needs G36 package 0.2.7 or later. Before that, the G36 copy also ran on the Baron.
- Priming only watches (`START.method = 'watch'`): it counts fuel but never holds off a start, until the names below are checked.

## First flight card

No fixed-temperature canary is needed: the plugin reports what it did, and 12 different cylinder readings can only come from it.

**Without the console (do this first).** The Coherent debugger can crash the sim (twice on 2026-12-30, seconds after the line below). Load on a runway with the engines running, open the Lean page and look at the highlighted cylinder number: CHT 6 and EGT 5 on both engines means the plugin has the gauges. Stock highlights 1 on both.

If you do need the console, start the sim with `-DisableJSJIT` (Asobo's suggestion for debugger crashes; the sim runs JavaScript slower with it).

MFD console:

```
[window.__CNAV_BARON_ENGINE_PLUGIN__, window.CNAV && CNAV.aircraft.name, SimVar.GetSimVarValue('L:CNAV_ENG_GAUGES_MFD','number'), SimVar.GetSimVarValue('L:CNAV_ENG_UNMATCHED','number')]
```

| # | Do | Expect | Result |
|---|---|---|---|
| 1 | The line above | `[2, "G58", 6, 0]`: build 2, Baron, CHT on the Engine page plus EGT and CHT on the Lean page for two engines, all units recognised. The 6 is an estimate; 0 usually means a G36 package older than 0.2.7 is installed too: its copy took the gauges first. Update it, or check with `window.__CNAV_ENGINE_PLUGIN__` (13 or higher, or undefined) | 2026-12-30: `[1, "G58", 0, 0]`, with G36 0.2.4 (build 12) installed. Repeat after updating it |
| 2 | Lean page, both engines running | Six different bars per engine, for EGT and CHT | PASS 2026-12-30 |
| 3 | Lean the right engine only | Only the right engine's EGT and CHT move | PASS 2026-12-30 |
| 4 | `CNAV.temps()` with each cowl flap lever closed, then open | "cooling air" changes for that engine only, and goes up when open | PASS 2026-12-30: cooling air 0.21 closed, 0.34 open, right engine each time |
| 5 | Mag check at 1700 RPM, clean plugs | Note the drop on each engine and each magneto. Target 100 to 120. Too small: `single_magneto_efficiency` (G36: 0.945) | 2026-12-30: 1700 to 1670 on both, too small. 0.945 set in package 0.2.2; repeat |
| 6 | `CNAV.setFoul(1, 'L')`, mag check, then `CNAV.clean()` | Both engines run rough on the left magneto only (setFoul fouls both engines) | PASS 2026-12-30 |
| 7 | Engines off, `CNAV.fuel()` with each fuel pump switch at OFF, LO and HI | The `pump ... (B n)` part follows the right switch: G36 is 0 HI, 1 LO, 2 OFF. If B never changes, the switch has another name | PASS 2026-12-30: 0 HI, 1 LO, 2 OFF, right engine each time. But the plugin read the pump as off: fixed in build 2, repeat |
| 8 | Same, moving each mixture and throttle | The right engine's numbers move | PASS 2026-12-30 |
| 9 | Last, any engine temperature: `CNAV.start.method = 'valve'; CNAV.start.warmC = 300`, no prime, crank the left engine | It doesn't catch; `CNAV.fuel()` says `needs prime`, `valve` reads 0 while cranking and 1 afterwards; the right engine and the fuel selectors don't move | 2026-12-30: started, but the test was wrong: the engine was still warm (about 85 °C), and above 70 °C no prime is needed. `warmC = 300` makes a warm engine need one |

If 7 to 9 pass, change `START.method` to `'valve'` in `engine-plugin.js` and priming is on. `'watch'` in the console turns it off again until the next load.

Then tune for this installation: CHT in climb and cruise (cowling and cowl flaps differ from the G36), and RPM lost per misfire (`kick`).

## Edit

1. Edit `PackageSources/html_ui/CessnadavBaronEnginePlugin/engine-plugin.js`.
2. `python tools/build.py --install` (checks, tests, builds, installs), and restart the sim.

Never edit the copy in Community: MSFS cuts a file off at the size recorded in `layout.json`. A model fix that applies to both airplanes has to be made in both repos.
