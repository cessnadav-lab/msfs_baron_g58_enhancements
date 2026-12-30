#!/usr/bin/env python3
"""Build the mod as one folder for the Community folder. No Dev Mode, no Build and Mount.

    python tools/build.py             # check, test, build dist/package/<package>/ and a release zip
    python tools/build.py --install   # the same, then put it in the Community folder

Restart the sim after installing (it reads Community only at startup).
--community PATH   use this Community folder instead of finding it
--no-test          skip the engine plugin tests

Packaging is tools/build_package.py, which CI uses too. Don't mount the project in Dev Mode while
the built folder is in Community: the sim would load the mod twice.
"""
import argparse
import importlib.util
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NAME = next((ROOT / "PackageDefinitions").glob("*.xml")).stem
OUT = ROOT / "dist" / "package" / NAME
CREATOR = "cessnadav-lab"
OLD_PACKAGES = ["cessnadav-engine-plugin"]  # the first engine plugin: replaced by the copies inside the G36 and G58 packages


def fail(msg):
    sys.exit(f"BUILD STOPPED: {msg}")


def check(run_tests):
    if subprocess.run([sys.executable, str(ROOT / "tools" / "validate.py")]).returncode:
        fail("tools/validate.py found errors (above).")
    if not run_tests:
        print("Engine plugin tests: skipped (--no-test).")
        return
    node = shutil.which("node")
    if not node:
        print("Engine plugin tests: SKIPPED, Node.js isn't installed. The build doesn't need it.")
        return
    r = subprocess.run([node, str(ROOT / "tests" / "engine-plugin.test.mjs")], capture_output=True, text=True)
    passed = len(re.findall(r"^PASS", r.stdout, re.M))
    if r.returncode or not passed or re.search(r"^FAIL", r.stdout, re.M):
        print(r.stdout, r.stderr)
        fail("the engine plugin tests failed (above).")
    print(f"Engine plugin tests: {passed} passed.")


def build():
    spec = importlib.util.spec_from_file_location("build_package", ROOT / "tools" / "build_package.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    name, version, out, _, content = mod.build()
    print(f"Built {out.relative_to(ROOT).as_posix()} {version} ({len(content)} files).")


def find_community():
    """The sim records its packages folder in UserCfg.opt (Store and Steam editions)."""
    cfgs = []
    if os.environ.get("LOCALAPPDATA"):
        cfgs.append(Path(os.environ["LOCALAPPDATA"]) / "Packages" / "Microsoft.Limitless_8wekyb3d8bbwe" / "LocalCache" / "UserCfg.opt")
    if os.environ.get("APPDATA"):
        cfgs.append(Path(os.environ["APPDATA"]) / "Microsoft Flight Simulator 2024" / "UserCfg.opt")
    for cfg in cfgs:
        folders = [cfg.parent / "Packages" / "Community"]
        if cfg.is_file():
            m = re.search(r'InstalledPackagesPath\s+"([^"]+)"', cfg.read_text(encoding="utf-8", errors="replace"))
            if m:
                folders.insert(0, Path(m.group(1)) / "Community")
        for f in folders:
            if f.is_dir():
                return f
    fail("couldn't find the Community folder. Use --community PATH.")


def check_ours(folder):
    """Stop unless the folder's manifest says it's ours."""
    try:
        creator = json.loads((folder / "manifest.json").read_text(encoding="utf-8-sig")).get("creator")
    except (OSError, ValueError):
        creator = None
    if creator != CREATOR:
        fail(f"{folder} exists but isn't marked as made by {CREATOR}. Move it away yourself, then run this again.")


def remove(folder):
    """Rename first: if the sim has a file open that fails cleanly, with nothing half deleted."""
    doomed = folder.with_name(folder.name + ".removing")
    try:
        if doomed.exists():
            shutil.rmtree(doomed)
        folder.rename(doomed)
        shutil.rmtree(doomed)
    except OSError as e:
        fail(f"couldn't replace {folder} ({e}). Close the sim and run this again.")


def install(community):
    if not community.is_dir():
        fail(f"{community} isn't a folder.")
    target = community / NAME
    old = [community / n for n in [NAME] + OLD_PACKAGES if (community / n).exists()]
    for folder in old:
        check_ours(folder)
    for folder in old:
        remove(folder)
    shutil.copytree(OUT, target)
    print(f"Installed to {target}")
    for folder in old:
        if folder != target:
            print(f"Removed the old separate package {folder.name}: it's included now.")
    print("Restart the sim to load it.")


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--install", action="store_true")
    a.add_argument("--community", type=Path)
    a.add_argument("--no-test", action="store_true")
    a = a.parse_args()
    check(not a.no_test)
    build()
    if a.install or a.community:
        install(a.community or find_community())


if __name__ == "__main__":
    main()
