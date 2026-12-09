#!/usr/bin/env python3
"""Light checks for the Baron G58 patch package. Run from the repo root:

    python tools/validate.py

Errors (exit 1):
  - the PackageDefinition's ModularSimObject folder doesn't match PackageSources
  - a packaged file that would SHADOW an encrypted stock file (it's listed in
    reference/stock-2024/vfs-tree.txt): the patch would replace content nobody can see
  - a packaged file in a folder whose stock contents aren't catalogued in vfs-tree.txt
    (we can't prove it doesn't shadow something)
  - anything under common/ (the base aircraft; never patch it)
  - a cfg that doesn't parse, or repeats a section or a key
  - reference_datum_position in a patch flight_model.cfg (it belongs to common)
Warnings:
  - CANARY or TODO markers still present
"""
import configparser
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
AIRPLANES = ROOT / "PackageSources" / "SimObjects" / "Airplanes"
PKGDEF = ROOT / "PackageDefinitions" / "cessnadav-aircraft-baron-g58-enhanced.xml"
TREE = ROOT / "reference" / "stock-2024" / "vfs-tree.txt"

errors, warnings = [], []


def rel(p):
    return p.relative_to(ROOT).as_posix()


def load_tree():
    dirs, files = set(), set()
    for line in TREE.read_text(encoding="utf-8").splitlines():
        line = line.split("#", 1)[0].strip().lower()
        if not line:
            continue
        (dirs if line.endswith("/") else files).add(line.rstrip("/"))
    return dirs, files


def parse(path):
    cp = configparser.ConfigParser(
        strict=True, interpolation=None, inline_comment_prefixes=(";", "//"),
        comment_prefixes=(";", "//", "#"), delimiters=("=",),
    )
    cp.optionxform = str.lower  # MSFS keys are case-insensitive
    cp.read_string(path.read_text(encoding="utf-8-sig", errors="replace"), source=str(path))
    return cp


def main():
    xml = PKGDEF.read_text(encoding="utf-8")
    m = re.search(r"<Type[^>]*>ModularSimObject</Type>.*?<AssetDir>PackageSources\\SimObjects\\Airplanes\\([^\\<]+)\\?</AssetDir>"
                  r".*?<OutputDir>SimObjects\\Airplanes\\([^\\<]+)\\?</OutputDir>", xml, re.S)
    if not m:
        errors.append("PackageDefinition: couldn't find the ModularSimObject AssetDir/OutputDir")
        return
    asset, output = m.groups()
    if asset.lower() != output.lower():
        errors.append(f"PackageDefinition AssetDir '{asset}' != OutputDir '{output}'")
    if "SIMOBJECTS_PATCH" not in xml:
        errors.append("PackageDefinition: PackageOrderHint must be SIMOBJECTS_PATCH (mount after stock)")
    base = AIRPLANES / asset
    if not base.is_dir():
        errors.append(f"PackageDefinition points at '{asset}' but {rel(base)} doesn't exist")
        return

    dirs, stock_files = load_tree()
    for f in sorted(p for p in base.rglob("*") if p.is_file()):
        r = f.relative_to(base).as_posix().lower()
        if r.startswith("common/"):
            errors.append(f"{rel(f)}: never patch common/ (the base aircraft)")
        elif r in stock_files:
            errors.append(f"{rel(f)}: SHADOWS an encrypted stock file; it would replace content we can't see")
        elif f.parent.relative_to(base).as_posix().lower() not in dirs:
            errors.append(f"{rel(f)}: folder isn't catalogued in {rel(TREE)}; list its stock files first")

        if f.suffix.lower() != ".cfg":
            continue
        text = f.read_text(encoding="utf-8-sig", errors="replace")
        for marker in ("CANARY", "TODO"):
            if marker in text:
                warnings.append(f"{rel(f)}: still has {marker} markers")
        try:
            cp = parse(f)
        except configparser.Error as e:
            errors.append(f"{rel(f)}: {str(e).splitlines()[0]}")
            continue
        if f.name.lower() == "flight_model.cfg":
            for s in cp.sections():
                if "reference_datum_position" in cp[s]:
                    errors.append(f"{rel(f)}: reference_datum_position belongs to common; don't patch it")


if __name__ == "__main__":
    main()
    for w in warnings:
        print(f"WARN  {w}")
    for e in errors:
        print(f"ERROR {e}")
    print(f"\n{len(errors)} error(s), {len(warnings)} warning(s)")
    sys.exit(1 if errors else 0)
