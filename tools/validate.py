#!/usr/bin/env python3
"""Light checks for the Baron G58 patch package. Run from the repo root:

    python tools/validate.py

Package design (2026-12-18, proven on the G36 Bonanza): our OWN preset,
presets/cessnadav/<name>/config/, shown as a separate variant; stock stays untouched.

Errors (exit 1):
  - the PackageDefinition's ModularSimObject folder doesn't match PackageSources
  - a packaged file that would SHADOW an encrypted stock file (listed in
    reference/stock-2024/vfs-tree.txt)
  - a file anywhere but presets/cessnadav/<name>/config/ or a new common/panel.<name>/
    (attachment-level cfgs broke the stock Baron in Dec 2026; stock folders never)
  - our preset missing aircraft.cfg / attached_objects.cfg, or reusing a stock title
  - a cfg (other than aircraft.cfg / attached_objects.cfg) without [MODULAR_MERGE] auto = true,
    or with keys under [MODULAR_MERGE] (a key above its section header)
  - a cfg that doesn't parse, or repeats a section or a key
  - reference_datum_position in our flight_model.cfg (it belongs to common)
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
    # The sim ignores leading whitespace; configparser would read an indented line as part of the
    # previous value (an uncommented " [SECTION]" swallowed the section after it).
    text = path.read_text(encoding="utf-8-sig", errors="replace")
    cp.read_string("\n".join(line.lstrip() for line in text.splitlines()), source=str(path))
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
    stock_titles = {"beechcraft baron g58", "beechcraft baron g58 private charter"}
    presets = set()
    for f in sorted(p for p in base.rglob("*") if p.is_file()):
        r = f.relative_to(base).as_posix().lower()
        folder = f.parent.relative_to(base).as_posix().lower()
        if r in stock_files or folder in dirs:
            errors.append(f"{rel(f)}: stock path; shadowing replaces encrypted stock content (and doesn't take effect)")
            continue
        if re.fullmatch(r"common/panel\.[a-z0-9_]+", folder):
            continue
        if not re.fullmatch(r"presets/cessnadav/[a-z0-9_]+/config", folder):
            errors.append(f"{rel(f)}: only presets/cessnadav/<name>/config/ or common/panel.<name>/ "
                          "(attachment-level cfgs broke the stock Baron, Dec 2026)")
            continue
        presets.add(f.parent)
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
        name = f.name.lower()
        if name == "aircraft.cfg":
            titles = re.findall(r'title\s*=\s*"([^"]+)"', text)
            if not titles:
                errors.append(f"{rel(f)}: needs [FLTSIM.0] title = \"...\"")
            for t in titles:
                if t.strip().lower() in stock_titles:
                    errors.append(f"{rel(f)}: title '{t}' is a stock title; make it unique")
            continue
        if name == "attached_objects.cfg":
            continue
        mm = {x.lower(): x for x in cp.sections()}.get("modular_merge")
        if not mm or cp[mm].get("auto", "").strip().lower() not in ("true", "1"):
            errors.append(f"{rel(f)}: keep [MODULAR_MERGE] auto = true or common stops merging in")
        elif [k for k in cp[mm] if k != "auto"]:
            errors.append(f"{rel(f)}: {', '.join(k for k in cp[mm] if k != 'auto')} under [MODULAR_MERGE]: "
                          "move each key under its section header")
        if name == "flight_model.cfg":
            for sec in cp.sections():
                if "reference_datum_position" in cp[sec]:
                    errors.append(f"{rel(f)}: reference_datum_position belongs to common; don't patch it")
    for d in presets:
        for need in ("aircraft.cfg", "attached_objects.cfg"):
            if not (d / need).exists():
                errors.append(f"{rel(d)}: missing {need}")

if __name__ == "__main__":
    main()
    for w in warnings:
        print(f"WARN  {w}")
    for e in errors:
        print(f"ERROR {e}")
    print(f"\n{len(errors)} error(s), {len(warnings)} warning(s)")
    sys.exit(1 if errors else 0)
