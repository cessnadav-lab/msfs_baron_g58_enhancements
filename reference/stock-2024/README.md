# Stock MSFS 2024 Baron G58 baseline

These are unmodified copies of the stock config files, checked in as their own commit. They are **reference only** and are not packaged. They are here so that:

- every value in the preset layer can be compared with what it overrides, and
- `tools/validate.py` can flag preset keys that don't exist in stock (usually a typo, and the sim silently ignores a misspelled key).

## How to dump them

1. In MSFS 2024, turn on Developer Mode, then go to **Tools > Virtual File System**.
2. In the **VFS Projector** section, run the PowerShell command it shows, then start the projector and open it in File Explorer.
3. Load the stock Baron once first, so its streamed files are mounted.
4. Find `SimObjects\Airplanes\<baron folder>\`. **Write down the exact folder name.** The package definition and the `PackageSources` path assume `asobo_baron_g58`; rename both if the real name differs.
5. Copy these files into this folder, keeping the structure:

```
reference/stock-2024/
  common/config/flight_model.cfg
  common/config/engines.cfg
  common/config/systems.cfg
  common/config/aircraft.cfg
  common/config/cockpit.cfg        (gauge limits the sim uses; systems reference)
  any other *.cfg in common/config (whole folder is fine)
  presets/<company>/<stock preset>/config/*.cfg   (all of them, including attached_objects.cfg)
```

6. Fill in `SOURCE.md` (sim version, date, VFS folder name) and commit the dump on its own, with no other changes: `baseline: stock MSFS 2024 Baron G58 cfg (sim x.y.z)`.

After a sim update, dump the files again into the same paths and commit. The diff shows what Asobo changed underneath us.
