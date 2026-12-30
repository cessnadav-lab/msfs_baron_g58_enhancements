# Engine plugin (Baron G58)

Engine behaviour the sim lacks: EGT and CHT for each of the 12 cylinders, spark plug fouling, and priming, flooding and vapor lock. It runs inside the G1000 NXi and ships in this package (`PackageSources/html_ui/`).

Forked on 2026-12-30 from the G36 plugin (`msfs_bonanza_g36_enhancements`, build 12), where the model is described: that repo's `docs/engine-plugin.md`. It reads no aircraft file, so the encrypted G58 is no obstacle. It only runs on "Beechcraft Baron G58 Enhanced"; the stock Baron is the control.

**Status: build 4 (test build).**

** First tests in the Baron 2026-12-30: gauges, temperatures and fouling work.** Tuning is still the G36's.

- One copy of the file handles both engines. Each keeps its own temperatures, 12 plugs, prime and vapor.
- The MFD calculates; the PFD only shows. If the MFD's numbers stop for 5 seconds, the gauges go back to the sim's own.
- Safe next to the G36 package: different file names, its own load-once flag, and only the copy for the airplane you're flying does anything. That needs G36 package 0.2.7 or later. Before that, the G36 copy also ran on the Baron.
- Priming is on since build 3, awaiting the start card below: without enough fuel (or flooded) a start is held off by shutting that engine's fuel valve while it cranks.

## First flight card

No fixed-temperature canary is needed: the plugin reports what it did, and 12 different cylinder readings can only come from it.

**Without the console (do this first).** The Coherent debugger keeps crashing the sim in the Baron (four times on 2026-12-30, two different crashes inside Coherent's JavaScript engine). One of them has the same stack as a crash on 2026-12-28, before the engine model existed. Load on a runway with the engines running, open the Lean page and look at the highlighted cylinder number: CHT 6 and EGT 5 on both engines means the plugin has the gauges. Stock highlights 1 on both.

If you do need the console, start the sim with `-DisableJSJIT` (Asobo's suggestion; it didn't stop the crashes, and JavaScript runs slower).

MFD console:

```
[window.__CNAV_BARON_ENGINE_PLUGIN__, window.CNAV && CNAV.aircraft.name, SimVar.GetSimVarValue('L:CNAV_ENG_GAUGES_MFD','number'), SimVar.GetSimVarValue('L:CNAV_ENG_UNMATCHED','number')]
```

| # | Do | Expect | Result |
|---|---|---|---|
| 1 | The line above | `[4, "G58", 6, 0]`: build 4, Baron, CHT on the Engine page plus EGT and CHT on the Lean page for two engines, all units recognised. The 6 is an estimate; 0 usually means a G36 package older than 0.2.7 is installed too: its copy took the gauges first. Update it, or check with `window.__CNAV_ENGINE_PLUGIN__` (13 or higher, or undefined) | 2026-12-30: `[1, "G58", 0, 0]`, with G36 0.2.4 (build 12) installed. Repeat after updating it |
| 2 | Lean page, both engines running | Six different bars per engine, for EGT and CHT | PASS 2026-12-30 |
| 3 | Lean the right engine only | Only the right engine's EGT and CHT move | PASS 2026-12-30 |
| 4 | `CNAV.temps()` with each cowl flap lever closed, then open | "cooling air" changes for that engine only, and goes up when open | PASS 2026-12-30: cooling air 0.21 closed, 0.34 open, right engine each time |
| 5 | Mag check at 1700 RPM, clean plugs | Note the drop on each engine and each magneto. Target 100 to 120. Too small: `single_magneto_efficiency` (G36: 0.945) | 2026-12-30: 1700 to 1670 on both, too small. 0.945: about 70 per side. 0.92: 100, PASS. 0.915 in package 0.2.5 |
| 6 | `CNAV.setFoul(1, 'L')`, mag check, then `CNAV.clean()` | Both engines run rough on the left magneto only (setFoul fouls both engines) | PASS 2026-12-30 |
| 7 | Engines off, `CNAV.fuel()` with each fuel pump switch at OFF, LO and HI | The `pump ... (B n)` part follows the right switch: G36 is 0 HI, 1 LO, 2 OFF. If B never changes, the switch has another name | PASS 2026-12-30: 0 HI, 1 LO, 2 OFF, right engine each time. But the plugin read the pump as off: fixed in build 2, repeat |
| 8 | Same, moving each mixture and throttle | The right engine's numbers move | PASS 2026-12-30 |
| 9 | Last, any engine temperature: `CNAV.start.method = 'valve'; CNAV.start.warmC = 300`, no prime, crank the left engine | It doesn't catch; `CNAV.fuel()` says `needs prime`, `valve` reads 0 while cranking and 1 afterwards; the right engine and the fuel selectors don't move | 2026-12-30: started, but the test was wrong: the engine was still warm (about 85 °C), and above 70 °C no prime is needed. `warmC = 300` makes a warm engine need one |

## Start card (no console; replaces steps 7 and 9)

Load cold and dark on the ground, about 20 °C or warmer. "Prime" is mixture and throttle full forward, pump on, then pump OFF and throttle back to just open.

| # | Do | Expect | Result |
|---|---|---|---|
| A | Left engine, no prime: mixture rich, crank 5 s | It doesn't catch. The fuel selectors and the right engine don't change | FAIL 2026-12-30, build 3: started, also after 15 s of priming (flooded). The fuel valve command was ignored |
| B | Left engine: prime 3 s on HI, crank | It starts and keeps running | |
| C | Right engine: prime 3 s on LO, crank | It doesn't catch (LO fills about six times slower) | |
| D | Right engine: prime 3 s on HI, crank | It starts; the left engine isn't affected | |
| E | While priming on HI, mixture and throttle full forward | Fuel flow gauge about 17 GPH for that engine; 0 with the pump off | |

Build 4 shows a green readout at the bottom of the MFD while a pump runs or an engine cranks, and for 20 s after. Photograph it if a step fails. `HOLDING (toggle)` or `(shutoff)` is the command that was sent last. It comes out again (`START.show = false`) once the start card passes, along with whichever command doesn't work.

What changed in build 4: `[DISABLED_CONTROLS] DisableFuelValveControls = 0` in `engines.cfg` (the G36's stock value; the Baron's is encrypted and may be 1), and the shutoff valve command as a second try. The fuel flow gauge now adds the pump's flow into a stopped engine: the sim's volumetric flow is engine air x mixture, so it's 0 without RPM.

A fails (it starts): the G58's fuel valve doesn't follow the event. B or D fails (it won't start): the pump isn't counted, or the valve doesn't open again. To turn priming off, set `START.method` to `'watch'` in `engine-plugin.js`, build and install.

Then tune for this installation: CHT in climb and cruise (cowling and cowl flaps differ from the G36), and RPM lost per misfire (`kick`).

## Edit

1. Edit `PackageSources/html_ui/CessnadavBaronEnginePlugin/engine-plugin.js`.
2. `python tools/build.py --install` (checks, tests, builds, installs), and restart the sim.

Never edit the copy in Community: MSFS cuts a file off at the size recorded in `layout.json`. A model fix that applies to both airplanes has to be made in both repos.
