#!/usr/bin/env python3
"""Light checks for the Baron G58 Enhanced package. Run from the repo root:

    python tools/validate.py

Errors (exit 1):
  - a preset cfg that doesn't parse, or that repeats a section or key
  - a preset cfg (other than attached_objects.cfg) missing [MODULAR_MERGE] auto = true
  - reference_datum_position set in the preset flight_model.cfg (the SDK forbids it)
  - the PackageDefinition's ModularSimObject folder doesn't match PackageSources/SimObjects/Airplanes/<name>
  - missing preset thumbnails, or thumbnails at the wrong size (if Pillow is installed)
Warnings:
  - a preset section or key that isn't in the stock baseline (usually a typo,
    which the sim silently ignores). Skipped until reference/stock-2024 is filled in.
  - TODO markers left in the preset files.
"""
import configparser
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
AIRPLANES = ROOT / "PackageSources" / "SimObjects" / "Airplanes"
PKGDEF = ROOT / "PackageDefinitions" / "cessnadav-aircraft-baron-g58-enhanced.xml"
STOCK = ROOT / "reference" / "stock-2024"
THUMBS = {  # file: (width, height) per SDK modular project structure
    "thumbnail.png": (720, 344),
    "thumbnail_button.png": (830, 260),
    "thumbnail_side.png": (930, 340),
}
NO_MERGE_REQUIRED = {"attached_objects.cfg"}
IGNORED_SECTIONS = {"version", "modular_merge"}

errors, warnings = [], []


def parse(path):
    cp = configparser.ConfigParser(
        strict=True, interpolation=None, inline_comment_prefixes=(";", "//"),
        comment_prefixes=(";", "//", "#"), delimiters=("=",),
    )
    cp.optionxform = str.lower  # MSFS keys are case-insensitive
    cp.read_string(path.read_text(encoding="utf-8-sig", errors="replace"), source=str(path))
    return cp


def rel(p):
    return p.relative_to(ROOT).as_posix()


def main():
    # 1. Package definition folder vs PackageSources folder
    if not PKGDEF.exists():
        errors.append(f"missing {rel(PKGDEF)}")
        return
    xml = PKGDEF.read_text(encoding="utf-8")
    m = re.search(r"<Type[^>]*>ModularSimObject</Type>.*?<AssetDir>PackageSources\\SimObjects\\Airplanes\\([^\\<]+)\\?</AssetDir>"
                  r".*?<OutputDir>SimObjects\\Airplanes\\([^\\<]+)\\?</OutputDir>", xml, re.S)
    if not m:
        errors.append("PackageDefinition: couldn't find the ModularSimObject AssetDir/OutputDir")
        return
    asset, output = m.group(1), m.group(2)
    on_disk = [d.name for d in AIRPLANES.iterdir() if d.is_dir()] if AIRPLANES.exists() else []
    if asset.lower() != output.lower():
        errors.append(f"PackageDefinition AssetDir folder '{asset}' != OutputDir folder '{output}'")
    if asset not in on_disk:
        errors.append(f"PackageDefinition points at '{asset}' but PackageSources has {on_disk}")
    base = AIRPLANES / asset

    # 2. Presets
    presets = [p for p in base.glob("presets/*/*") if p.is_dir()]
    if not presets:
        errors.append(f"no presets under {rel(base)}/presets/<company>/<preset>")
    for preset in presets:
        for name, size in THUMBS.items():
            t = preset / "thumbnail" / name
            if not t.exists():
                errors.append(f"missing {rel(t)}")
                continue
            try:
                from PIL import Image
                with Image.open(t) as im:
                    if im.size != size:
                        errors.append(f"{rel(t)} is {im.size}, expected {size}")
            except ImportError:
                pass

        for cfg in sorted((preset / "config").glob("*.cfg")):
            text = cfg.read_text(encoding="utf-8-sig", errors="replace")
            if "TODO" in text:
                warnings.append(f"{rel(cfg)}: still has TODO markers")
            try:
                cp = parse(cfg)
            except configparser.Error as e:
                errors.append(f"{rel(cfg)}: {str(e).splitlines()[0]}")
                continue
            secs = {s.lower(): s for s in cp.sections()}
            if cfg.name not in NO_MERGE_REQUIRED:
                if "modular_merge" not in secs or cp[secs["modular_merge"]].get("auto", "").strip().lower() not in ("true", "1"):
                    errors.append(f"{rel(cfg)}: missing [MODULAR_MERGE] auto = true")
            if cfg.name == "flight_model.cfg":
                for s in cp.sections():
                    if "reference_datum_position" in cp[s]:
                        errors.append(f"{rel(cfg)}: reference_datum_position must stay in common (SDK rule)")

            # 3. Typo check against the stock baseline
            stock_cfg = STOCK / "common" / "config" / cfg.name
            if not stock_cfg.exists() or cfg.name == "aircraft.cfg":
                continue
            try:
                stock = parse(stock_cfg)
            except configparser.Error as e:
                warnings.append(f"{rel(stock_cfg)}: unparseable baseline ({str(e).splitlines()[0]}); typo check skipped")
                continue
            stock_secs = {s.lower(): s for s in stock.sections()}
            for s in cp.sections():
                if s.lower() in IGNORED_SECTIONS:
                    continue
                if s.lower() not in stock_secs:
                    warnings.append(f"{rel(cfg)}: section [{s}] isn't in stock {cfg.name}")
                    continue
                for k in cp[s]:
                    if k not in stock[stock_secs[s.lower()]]:
                        warnings.append(f"{rel(cfg)}: [{s}] {k} isn't in stock (typo, or a key stock leaves at default?)")

    if not (STOCK / "common" / "config" / "flight_model.cfg").exists():
        warnings.append("reference/stock-2024 is empty: typo check skipped (see reference/stock-2024/README.md)")


if __name__ == "__main__":
    main()
    for w in warnings:
        print(f"WARN  {w}")
    for e in errors:
        print(f"ERROR {e}")
    print(f"\n{len(errors)} error(s), {len(warnings)} warning(s)")
    sys.exit(1 if errors else 0)
