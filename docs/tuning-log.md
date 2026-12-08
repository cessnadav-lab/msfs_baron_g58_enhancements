# Flight model tuning log

One row per change, newest at the bottom. "Old" is the inherited stock value unless an earlier row changed it. Keep the reason in stability-and-control terms (what you expect to move: static margin, short-period frequency or damping, control power, stick force per g), so a later in-sim result can confirm or refute it.

Test protocol for pitch changes (keep it the same so results compare):
- Same weight and CG loadout each time (record it), same altitude and IAS, trimmed hands-off.
- Doublet or step on the elevator, then note overshoot, number of oscillations to settle, and the period.
- In VR, note subjectively how the airplane feels to fly by hand on the ILS.

| # | Date | File / section | Parameter | Old → New | Reason (expected effect) | In-sim result | Keep? |
|---|---|---|---|---|---|---|---|
| 0 | | flight_model.cfg / — | (canary) | — | Prove the preset layer merges | | remove after |
