## Summary
<!-- What changes, and why. Link any issue (e.g. Fixes #12). -->

## Scope
- [ ] Flight model (`flight_model.cfg`)
- [ ] Engines / propeller (`engines.cfg`)
- [ ] Systems / electrical / fuel (`systems.cfg`, `[FUEL]` / `[FUEL_SYSTEM]`)
- [ ] Panel / other package files
- [ ] Documentation / CI / tools only

## Basis for each changed value
<!-- One line per value: key, old -> new, and the source (POH page, Textron S&D section, TCDS, a
     calibration against a published figure, or "feel" with the test you flew). See CONTRIBUTING.md. -->
| Key | Old -> New | Basis |
|---|---|---|
|  |  |  |

## Checklist
- [ ] `python tools/validate.py` passes (0 errors)
- [ ] `python tools/build_package.py` builds
- [ ] Every changed value has a row in `docs/tuning-log.md` (flight model) or `docs/systems-tuning-log.md` (engines, systems, fuel) and, if new, a source in `docs/sources.md`
- [ ] No third-party values or files (Black Square, other payware, the GPL G36 Improvement Project) and no Asobo stock files
- [ ] Flown in MSFS 2024, side by side with the stock "Beechcraft Baron G58" in the same session

## Test flight
- **Sim version:** <!-- e.g. 1.9.37 -->
- **What you flew:** <!-- e.g. fdr routine F2/F3 at 5,000 ft, 3,400 lb, mid CG; or a description -->
- **Result vs target:** <!-- numbers if you have them; FDR report snippets welcome -->
