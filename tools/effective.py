#!/usr/bin/env python3
"""Show what the Enhanced preset overrides, next to the stock value it replaces.
Run from the repo root:

    python tools/effective.py engines.cfg            # every override in the preset file
    python tools/effective.py engines.cfg PISTON_ENGINE
    python tools/effective.py flight_model.cfg FUEL_SYSTEM

"Stock" is the stock preset's value if the stock preset sets the key, otherwise
common/config's. Use it for the "Old" column of the tuning logs.

With a section argument, every stock key in that section is listed too, so you
can see what's available to override.
"""
import configparser
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STOCK = ROOT / "reference" / "stock-2024"
PRESETS = ROOT / "PackageSources" / "SimObjects" / "Airplanes"
SKIP = {"version", "modular_merge"}


def load(path):
    cp = configparser.ConfigParser(
        strict=False, interpolation=None, inline_comment_prefixes=(";", "//"),
        comment_prefixes=(";", "//", "#"), delimiters=("=",),
    )
    cp.optionxform = str.lower
    if path and path.exists():
        cp.read_string(path.read_text(encoding="utf-8-sig", errors="replace"), source=str(path))
    return cp


def sections(cp):
    return {s.lower(): cp[s] for s in cp.sections() if s.lower() not in SKIP}


def main(argv):
    if not argv:
        print(__doc__)
        return 2
    name = argv[0]
    want = argv[1].strip("[]").lower() if len(argv) > 1 else None

    common = sections(load(STOCK / "common" / "config" / name))
    stock_presets = sorted(STOCK.glob(f"presets/*/*/config/{name}"))
    stock_preset = sections(load(stock_presets[0])) if stock_presets else {}
    ours_paths = sorted(PRESETS.glob(f"*/presets/cessnadav/*/config/{name}"))
    if not ours_paths:
        print(f"no preset {name} under PackageSources")
        return 1
    ours = sections(load(ours_paths[0]))

    if not common:
        print(f"(no stock baseline for {name} yet: reference/stock-2024 is empty)\n")

    def stock_val(sec, key):
        for src, label in ((stock_preset, "preset"), (common, "common")):
            if sec in src and key in src[sec]:
                return src[sec][key], label
        return None, None

    secs = [want] if want else sorted(set(ours))
    if not secs:
        print(f"the Enhanced preset's {name} doesn't override anything yet")
    for sec in secs:
        print(f"[{sec.upper()}]")
        keys = set(ours.get(sec, {}))
        if want:
            keys |= set(common.get(sec, {})) | set(stock_preset.get(sec, {}))
        if not keys:
            print("  (no keys)")
        for key in sorted(keys):
            new = ours.get(sec, {}).get(key)
            old, where = stock_val(sec, key)
            if new is None:
                print(f"  {key:40} {old}   [{where}]")
            elif old is None:
                print(f"* {key:40} (not in stock) -> {new}")
            elif old.strip() == new.strip():
                print(f"= {key:40} {new}   (same as stock {where}: drop it?)")
            else:
                print(f"* {key:40} {old} -> {new}   [{where}]")
        print()
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
