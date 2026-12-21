# Sources

Every value in the Enhanced preset needs a basis here: a published specification, a value
carried over from the G36 Bonanza Enhanced (same engine family, same method) with the scaling
shown, or a calibration against a published Baron figure (logged in `tuning-log.md` /
`systems-tuning-log.md`). The stock Baron cfg files are encrypted, so "stock" means "key not set".
Black Square's files are a feel benchmark only (EULA): none of their values are used.

## Documents

| Ref | Document | Where |
|---|---|---|
| TCDS | FAA Type Certificate Data Sheet 3A16 (Beech 55/56/58/95) | FAA DRS |
| EASA | EASA TCDS IM.A.280 issue 4 (G58 section) | https://www.easa.europa.eu/sites/default/files/dfu/EASA.IM_.A.280_Issue%204_20180621.pdf |
| CONT | Continental Avgas 550 series spec sheet | https://continental.aero/wp-content/uploads/2026/03/Continental-specsheet-Avgas-550-Engine-Series-v4_WEB.pdf |
| S&D | Textron Specification & Description, G58 (June 2022) | David's copy (see docs/reference/g58-reference-data.md) |
| GPG | Garmin G1000 G58 pilot's guide / cockpit reference guide | Garmin |
| POH | Beechcraft G58 POH/AFM P/N 58-590000-67 (calibration targets) | to obtain |
| G36 | msfs_bonanza_g36_enhancements: docs/sources.md and the Enhanced preset | sister repo |

## Engine (engines.cfg [PISTON_ENGINE])

| Key | Value | Basis |
|---|---|---|
| (engine) | 2 x Continental IO-550-C, 2700 rpm (300 hp) all operations | EASA; S&D |
| number_of_cylinders | 6 | CONT |
| cylinder_displacement | 92 | CONT: 552 in^3 / 6 |
| compression_ratio | 8.5 | CONT |
| max_rated_hp / max_rated_rpm | 300 / 2700 | EASA, CONT |
| fuel_flow_scalar | 1.08 | Calibration carried from G36 (same engine family). Re-check: full-rich climb flow, LOP cruise ~13 GPH/side (reference-data F6) |
| power_scalar | 0.95 | Calibration carried from G36. Re-check against POH climb/cruise |
| egt_peak_temperature / egt_tc | 1900 / 1.0 | Calibration carried from G36 (Garmin Lean page peak) |

## Propeller (engines.cfg [PROPELLER])

| Key | Value | Basis |
|---|---|---|
| propeller model | McCauley 3AF32C512-( )/( )-82NEA-5 | S&D (McCauley 3-blade, full feathering); EASA lists its settings |
| propeller_blades | 3 | S&D |
| propeller_diameter | 6.42 ft | EASA: max 77 in, min 76.5 in |
| beta_min | 15.2 | EASA: low 15.2 +/- 0.2 deg at the 30 in station |
| beta_feather | 82.4 | EASA: feather 82.4 +/- 0.5 deg |
| beta_max, propeller_moi, thrust_scalar, prop_mod_*, governor, tables | not set | No published value (no high stop listed for these feathering props); calibrate against POH |

Alternative in the TCDS: Hartzell PHC-J3YF-2UF/FC7663(K)-2R, 74-76 in, low 13.0, start lock 18.5,
feather 82.0 deg at 30 in. Not used: the current-production S&D specifies McCauley.

## Airframe (flight_model.cfg)

| Item | Value | Basis |
|---|---|---|
| Max takeoff / landing / ramp weight | 5500 / 5400 / 5524 lb | EASA |
| Span / length | 37 ft 10 in / 29 ft 10 in | EASA |
| Fuel per wing (wet tips) | 100 gal total, 97 usable (194 usable total) | EASA; S&D |
| Datum | 83.1 in forward of the forward jack points | EASA |
| CG range, control surface travel | not in EASA; in TCDS 3A16 / POH | to obtain |

### Inertia (Group A): G36 Enhanced values scaled to the Baron
Factors from published data: mass 5500 / 3650 = 1.51 (max takeoff weights, both TCDS); span
(37.83 / 33.5)^2 = 1.28; length (29.83 / 27.5)^2 = 1.18; plus two engine/prop masses
(~530 lb each: IO-550 dry weight per CONT plus prop) about 6.5 ft out, 2 x 16.5 slug x 6.5^2 =
~1400 slug ft^2 in roll and yaw. A physically consistent first guess, not a measured inertia:
pitch 6200, roll 9100, yaw 14400. Re-derive when the G36 values change.

### Stability, control, steering (Groups B, D)
G36 Enhanced values as of 2026-12-21 (themselves calibrated by test, see the G36 repo). Starting
points only; tune the Baron by the same test cards.

### Not set
Geometry, CG, contact points (point.N steering angle), drag scalars, gear and flap drag: stock
values can't be seen and point.N needs the whole stock line. Drag is calibrated against the Baron
POH, not carried over.
