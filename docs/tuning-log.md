# Flight model tuning log

One row per change, newest at the bottom. The stock cfg values can't be read (they're encrypted), so **"Old" is the measured stock behaviour**, or the value from an earlier row of this log. Keep the reason in stability-and-control terms (what you expect to move: static margin, short-period frequency or damping, control power, stick force per g), so a later in-sim result can confirm or refute it. "No effect" is a result too: it usually means the stock preset sets that key and pins it.

## Canary tests (run first, then delete the canary lines)

Build with both canaries in `function_exterior_baron/config/flight_model.cfg`, then load the standard (non-charter) Baron:

- **#0a, on the ground:** open the payload / weight & balance page. With `empty_weight = 6000`, total weight should be roughly 2,000 lb higher than without the package. While you're there, check that the pilot, passenger and baggage stations are all still present.
- **#0b, in flight:** at a fixed manifold pressure and RPM (for example 25 in. / 2500 at 6,000 ft), cruise IAS should be far lower than stock with `parasite_drag_scalar = 2`.
- Also check cockpit tooltips on Baron-specific controls, which a modder saw lose localization when patching another stock aircraft.

| Canary | Result | Means |
|---|---|---|
| #0a and #0b both visible | — | The attachment patch merges: start tuning |
| One visible, the other not | — | The patch works; the dead one is pinned by the stock preset (note which section) |
| Neither visible | — | The patch isn't merging: check the build/mount and load order before anything else |

## Test protocol for pitch changes (keep it the same so results compare)
- Same weight and CG loadout each time (record it), same altitude and IAS, trimmed hands-off.
- Doublet or step on the elevator, then note overshoot, number of oscillations to settle, and the period.
- Fly the same test, at the same conditions, in the reference aircraft (Black Square Baron in MSFS, REP Baron in X-Plane 12) to get target values.
- In VR, note subjectively how the airplane feels to fly by hand on the ILS.

| # | Date | File / section | Parameter | Old (stock behaviour or prior value) → New | Reason (expected effect) | In-sim result | Keep? |
|---|---|---|---|---|---|---|---|
| 0a | | flight_model.cfg / WEIGHT_AND_BALANCE | empty_weight | ? → 6000 | Canary: prove the attachment patch merges (ground check) | | delete |
| 0b | | flight_model.cfg / FLIGHT_TUNING | parasite_drag_scalar | ? → 2 | Canary: prove it merges in flight | | delete |
