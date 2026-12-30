#!/usr/bin/env python3
"""Build the Community-folder package without MSFS Dev Mode. Run from the repo root:

    python tools/build_package.py            # build dist/package/<name>/ and dist/<name>-v<version>.zip
    python tools/build_package.py --check    # also fail if a release tag doesn't match the version

This package holds only text and image files (cfg, xml, jpg), which the MSFS package builder
copies as they are. This script does the same copy from the PackageDefinition's AssetGroups,
then writes manifest.json and layout.json the way the builder does:
  - layout.json: every file except itself and manifest.json, lower-case path, size, and date
    (Windows FILETIME); UTF-8 without a BOM.
  - manifest.json: pure ASCII; total_package_size = the sum of the layout sizes.
The version comes from <AssetPackage Version="..."> in PackageDefinitions/<name>.xml, the
single place to bump it. Dates are the last commit time, so a rebuild of the same commit is
byte-identical.

To test locally use tools/build.py --install, which runs this and installs the result; this is what CI ships.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"

# Fields the MSFS 2024 builder writes for this kind of package (copied from a Dev Mode build).
MIN_GAME_VERSION = "1.9.37"
MIN_COMPAT_VERSION = "9.35.0.265"
BUILDER = "Microsoft Flight Simulator 2024"
TEXT_SUFFIXES = {".cfg", ".xml", ".txt", ".js", ".html", ".css", ".loc"}     # shipped with CRLF, like a Windows build
ALLOWED_SUFFIXES = TEXT_SUFFIXES | {".jpg", ".jpeg", ".png", ".json"}
FILETIME_EPOCH = 116444736000000000          # 1970-01-01 in 100 ns ticks since 1601-01-01


def fail(msg):
    print(f"ERROR {msg}")
    sys.exit(1)


def commit_filetime():
    try:
        out = subprocess.run(["git", "log", "-1", "--format=%ct"], cwd=ROOT, capture_output=True, text=True, check=True)
        secs = int(out.stdout.strip())
    except Exception:
        secs = int(os.environ.get("SOURCE_DATE_EPOCH", "0")) or 0
    return FILETIME_EPOCH + secs * 10_000_000


def win_path(p):
    return Path(*p.replace("\\", "/").strip("/").split("/"))


def read_definition():
    defs = sorted((ROOT / "PackageDefinitions").glob("*.xml"))
    if len(defs) != 1:
        fail(f"expected one PackageDefinitions/*.xml, found {len(defs)}")
    pdef = defs[0]
    root = ET.parse(pdef).getroot()
    version = root.get("Version", "")
    if not re.fullmatch(r"\d+\.\d+\.\d+", version):
        fail(f"{pdef.name}: AssetPackage Version '{version}' must be MAJOR.MINOR.PATCH")
    items = root.find("ItemSettings")
    info = {k: (items.findtext(k) or "").strip() for k in ("ContentType", "Title", "Manufacturer", "Creator")}
    groups = []
    for g in root.iter("AssetGroup"):
        groups.append((g.findtext("Type", "").strip(), win_path(g.findtext("AssetDir", "")), win_path(g.findtext("OutputDir", ""))))
    if not groups:
        fail(f"{pdef.name}: no AssetGroups")
    return pdef.stem, version, info, (root.findtext("PackageOrderHint") or "").strip(), groups


def build():
    name, version, info, order_hint, groups = read_definition()
    out = DIST / "package" / name
    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)

    files = []
    for gtype, src, dst in groups:
        src_dir = ROOT / src
        if not src_dir.is_dir():
            fail(f"AssetGroup {gtype}: {src} doesn't exist")
        for f in sorted(p for p in src_dir.rglob("*") if p.is_file()):
            rel = f.relative_to(src_dir)
            if f.suffix.lower() not in ALLOWED_SUFFIXES:
                fail(f"{f.relative_to(ROOT)}: '{f.suffix}' isn't a plain-copy file type; build this one in Dev Mode")
            if gtype == "ContentInfo" and rel.as_posix().lower() == "thumbnail.jpg":
                rel = Path("Thumbnail.jpg")                     # what the builder names it
            target = out / dst / rel
            target.parent.mkdir(parents=True, exist_ok=True)
            data = f.read_bytes()
            if f.suffix.lower() in TEXT_SUFFIXES:
                data = data.replace(b"\r\n", b"\n").replace(b"\n", b"\r\n")
            target.write_bytes(data)
            files.append(target)

    date = commit_filetime()
    # Lower case like the builder's, except html_ui: that's how the engine plugin was tested on the G36.
    def layout_path(f):
        p = f.relative_to(out).as_posix()
        return p if p.startswith("html_ui/") else p.lower()
    content = [{"path": layout_path(f), "size": f.stat().st_size, "date": date} for f in files]
    content.sort(key=lambda e: e["path"].lower())
    paths = [e["path"].lower() for e in content]
    if len(set(paths)) != len(paths):
        fail("two files map to the same package path (paths are case-insensitive in the sim)")
    (out / "layout.json").write_bytes(json.dumps({"content": content}, indent=2).encode("utf-8"))

    manifest = {                                                 # the builder's key order
        "dependencies": [], "content_type": info["ContentType"], "title": info["Title"],
        "manufacturer": info["Manufacturer"], "creator": info["Creator"], "package_version": version,
        "minimum_game_version": MIN_GAME_VERSION, "minimum_compatibility_version": MIN_COMPAT_VERSION,
        "export_type": "Community", "builder": BUILDER, "package_order_hint": order_hint,
        "release_notes": {"neutral": {"LastUpdate": "", "OlderHistory": ""}},
        "total_package_size": str(sum(e["size"] for e in content)),
    }
    text = json.dumps(manifest, indent=2, ensure_ascii=True)
    (out / "manifest.json").write_bytes(text.encode("ascii"))

    zpath = DIST / f"{name}-v{version}.zip"
    with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED) as z:
        for f in sorted(p for p in out.rglob("*") if p.is_file()):
            zi = zipfile.ZipInfo(f"{name}/{f.relative_to(out).as_posix()}", date_time=(2026, 1, 1, 0, 0, 0))
            zi.compress_type = zipfile.ZIP_DEFLATED
            zi.external_attr = 0o644 << 16
            z.writestr(zi, f.read_bytes())
    return name, version, out, zpath, content


def main():
    name, version, out, zpath, content = build()
    print(f"built {out.relative_to(ROOT)} ({len(content)} files, {sum(e['size'] for e in content)} bytes)")
    print(f"zip   {zpath.relative_to(ROOT)}")
    if "--check" in sys.argv:
        layout = (out / "layout.json").read_bytes()
        if layout[:1] != b"{":
            fail("layout.json must start with '{' (no BOM)")
        (out / "manifest.json").read_bytes().decode("ascii")
        tag = os.environ.get("RELEASE_TAG", "")
        if tag and tag != f"v{version}":
            fail(f"tag {tag} doesn't match the package version v{version} (PackageDefinitions/{name}.xml)")
        print("CHECK OK")


if __name__ == "__main__":
    main()
