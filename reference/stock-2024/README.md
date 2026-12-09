# Stock MSFS 2024 Baron G58: what we can and can't see

The stock Baron's cfg files are **encrypted**. In the VFS projector the file names show up, but every file that matters (`flight_model.cfg`, `engines.cfg`, `systems.cfg`, `aircraft.cfg`, and `attached_objects.cfg` in the presets) opens as 0 bytes or "access denied". There is no stock baseline to commit or diff against.

What this folder holds instead:

- **`vfs-tree.txt`**: the stock file *names*, folder by folder. `tools/validate.py` uses it to make sure the package only **adds** files and never shadows (replaces) an encrypted stock file. Add a folder's listing here before patching into it (for example `attachments/asobo/function_interior_baron/config/`).

Where the "old value" comes from now:

- **Behaviour**, measured in flight with the unpatched aircraft (see the test protocol in `docs/tuning-log.md`).
- **Targets** from POH/AFM data (`docs/reference/g58-reference-data.md`) and from reference aircraft flown through the same tests.

Layout notes, inferred from Asobo's unencrypted DA62 SDK sample (not verified for the Baron):

- DA62: `common/flight_model.cfg` holds only the datum. The preset holds payload stations and fuselage drag bodies. The real flight model is in the `Function_Exterior` attachment, and the fuel system is in `Function_Interior`.
- Baron: `function_exterior_baron/config` has **no** `flight_model.cfg`, so the Baron's flight model must be in the encrypted `common` and/or preset files.
