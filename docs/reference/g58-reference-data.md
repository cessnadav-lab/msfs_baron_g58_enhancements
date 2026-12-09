# Baron G58 reference data (targets for systems tuning)

Real-world values to tune against. **Every row needs a source.** Rows marked `TODO` still need the POH/AFM (P/N 58-590000-67 and later revisions) or Continental IO-550-C data; don't tune against a TODO row.

Status: ✅ verified from a primary source · ⚠️ secondary source (press/magazine), confirm in the POH · TODO: no source yet.

## Airframe and powerplant

| ID | Item | Value | Status | Source |
|---|---|---|---|---|
| R1 | Engines | 2 × Continental IO-550-C, 300 hp each | ✅ | EASA TCDS for Baron 58; Textron G58 spec & description (Jun 2022) |
| R2 | Engine limit | 2700 RPM (300 hp), all operations | ✅ | EASA TCDS |
| R3 | Max cruise power | 2500 RPM, 25 in. Hg or full throttle | ✅ | Textron spec & description |
| R4 | Propellers | McCauley 3-blade aluminum, constant speed, full-feathering | ✅ (3-blade CS) / TODO (diameter, governor, feather/unfeather details, synchrophaser) | Textron spec & description |
| R5 | TBO | 1,900 h (current Textron spec; older sources say 1,700 h) | ✅ | Textron spec & description |

## Fuel

| ID | Item | Value | Status | Source |
|---|---|---|---|---|
| F1 | Usable fuel | 194 gal (734 L), 1,164 lb at 6.0 lb/gal | ✅ | Textron spec & description; Textron product page |
| F2 | Total capacity / unusable per side | TODO | TODO | POH Section 2 |
| F3 | Tank arrangement | Two independent systems, one per wing, joined by crossfeed; each engine has its own pumps | ✅ | Textron spec & description |
| F4 | Aux/boost pump function and switch logic | TODO | TODO | POH Section 7 |
| F5 | Full-power fuel flow (takeoff, full rich) per engine | TODO (EIS red line is 27 GPH; check POH) | TODO | POH Section 5 / Continental |
| F6 | LOP cruise fuel flow | ~26 GPH total (13/side) in AOPA's test flight, about 194 KTAS | ⚠️ | AOPA Pilot, Feb 2009 |
| F7 | Fuel quantity gauge range | 0–75+ gal per side ("> 75" on the G1000) | from EIS work | Garmin G58 pilot's guide (see `claude/baron-g58-twin-dial-design.md`) |

## Electrical

| ID | Item | Value | Status | Source |
|---|---|---|---|---|
| E1 | System voltage | 28 V | ✅ | Textron spec & description |
| E2 | Alternators | 2 × 100 A, gear-driven, one per engine | ✅ | Textron spec & description |
| E3 | Batteries | 2 × 24 V, 13 Ah sealed lead-acid main batteries, under the nose baggage floor | ✅ | Textron spec & description |
| E4 | Buses | Left and right buses, each with its own alternator and battery; L CB PANEL BUS fed from the right bus | ✅ | Textron spec & description |
| E5 | Standby attitude battery | ≥ 60 min | ✅ | Textron spec & description |

## Gear and flaps (values hand off to the flight-model chat)

| ID | Item | Value | Status | Source |
|---|---|---|---|---|
| G1 | VLO / VLE | 152 KIAS / 152 KIAS | ✅ | Textron spec & description |
| G2 | VFE approach / full | 152 KIAS / 122 KIAS | ✅ | Textron spec & description |
| G3 | Gear actuation, cycle time | Electric, manual crank backup; time TODO | ✅ / TODO | Textron spec & description; POH |
| G4 | Flap travel time | Electric; time TODO | ✅ / TODO | Textron spec & description; POH |

## Engine instrument limits (TODO, from the POH Section 2 / Garmin guide)

| ID | Item | POH | Sim (stock) | Notes |
|---|---|---|---|---|
| L1 | RPM arcs | white 0–2000, green 2000–2700, red 2700 (Garmin guide) | green 1800–2700 | display fixed in plugin; check whether any sim logic uses the 1800 figure |
| L2 | MAP arcs | TODO | white 10–15, green 15–29.6, white 29.6–35 | |
| L3 | Fuel flow arcs | 0–30 GPH scale, green 3–27, red 27–30 (Garmin guide) | TODO | is stock full-power FF in that band? (F5) |
| L4 | Oil pressure | TODO | TODO | |
| L5 | Oil temperature | TODO | TODO | |
| L6 | CHT | TODO | TODO | |
| L7 | EGT / TIT | TODO | TODO | |

## Leads carried over from the EIS work

The stock 2024 EIS config disagrees with the Garmin G58 guide (L1–L3, F7). The plugin fixes the display. What matters here is whether the **engine behaviour** underneath is right: full-power fuel flow, RPM limits and the governor range, tank capacities.
