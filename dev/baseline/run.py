"""Run from the project root with python dev/baseline/run.py."""
import argparse
import base64
import csv
import hashlib
import io
import json
from pathlib import Path
import platform
import shutil
import subprocess
import sys
import tempfile
import traceback
import zipfile

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
CONTROL = json.loads((HERE / "control.json").read_bytes())
EXPECTED = json.loads((HERE / "expected.json").read_bytes())


def sha(data):
    return hashlib.sha256(data).hexdigest()


def dump(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def copy_source(destination, from_archive):
    # Copy just the shipping tree into a new workspace. Never follow symlinks out of the project.
    if from_archive:
        archive = ROOT / CONTROL["archive"]
        if sha(archive.read_bytes()) != CONTROL["archiveSha256"]:
            raise ValueError("Control archive digest mismatch")
        with zipfile.ZipFile(archive) as package:
            for name in CONTROL["files"]:
                target = destination / name
                if not target.resolve().is_relative_to(destination):
                    raise ValueError(name)
                target.parent.mkdir(exist_ok=True, parents=True)
                target.write_bytes(package.read("Astra Game/" + name))
    else:
        names = ["index.html", "style.css", "README.md", "REFERENCE-NOTES.md"]
        for folder in ("engine", "assets", "output"):
            names.extend(f.relative_to(ROOT).as_posix() for f in (ROOT/folder).rglob("*") if f.is_file())
        for name in names:
            source = ROOT / name
            if not source.resolve().is_relative_to(ROOT):
                raise ValueError(name)
            if source.is_file():
                target = destination / name
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(source, target)
    files = {p.relative_to(destination).as_posix(): sha(p.read_bytes())
             for p in sorted(destination.rglob("*")) if p.is_file()}
    identifier = sha(json.dumps(files, sort_keys=True, separators=(",", ":")).encode())
    changes = [key for key in sorted(files.keys() | CONTROL["files"].keys())
               if files.get(key) != CONTROL["files"].get(key)]
    return {"id": identifier, "reference": CONTROL["id"], "count": len(files), "changes": changes,
            "source": CONTROL["archive"] if from_archive else "current project", "files": files}


def inventory(game, out, graph):
    from PIL import Image
    rows = []

    def row(name, category, data, usage, bitmap=True):
        width = height = ""
        if bitmap:
            with Image.open(io.BytesIO(data)) as im:
                width, height = im.size
                im.load()
        rows.append([name, category, usage, width, height, len(data), sha(data)])

    for file in sorted((game / "assets").rglob("*.webp")):
        if file.parent.name == "scenes":
            usage = "Title" if file.stem == "moon" else "Scene background"
        elif file.stem in ("Arun", "Mira", "Tomoe", "Kurogane"):
            usage = "Portrait"
        else:
            usage = "Story art" if file.stem in graph["panels"] else "Packaged spare"
        row(file.relative_to(game).as_posix(), "WebP", file.read_bytes(), usage)
    for file in sorted((game / "output").rglob("*")):
        if file.is_file():
            row(file.relative_to(game).as_posix(), file.suffix[1:], file.read_bytes(),
                "Story reference" if file.suffix == ".pdf" else "Previous gameplay capture", file.suffix == ".png")
    for filename, variable in (("vistas.js", "AstraVistas"), ("surface-data.js", "AstraSurfaceData")):
        script = (game / "engine" / filename).read_text(encoding="utf-8")
        atlas = json.loads(script.split("window." + variable, 1)[1].split("=", 1)[1].strip().rstrip(";"))
        for name, maps in atlas.items():
            if isinstance(maps, str):
                maps = {"vista": maps}
            for kind, uri in maps.items():
                data = base64.b64decode(uri.split(",", 1)[1], validate=True)
                row(f"engine/{filename}#{name}.{kind}", "Embedded WebP", data, kind)
    with (out / "assets.csv").open("w", encoding="utf-8", newline="") as file:
        writer = csv.writer(file)
        writer.writerow(["Asset or embedded key", "Format", "Use", "Width", "Height", "Bytes", "SHA-256"])
        writer.writerows(rows)
    missing = [k for k in graph["panels"] if not (game / "assets" / "panels" / (k + ".webp")).is_file()]
    return {"rows": len(rows), "missingPanels": missing, "decodedImages": sum(bool(r[3]) for r in rows)}


def regression(actual, graph):
    comparisons = {
        "three": actual["three"] == EXPECTED["three"],
        "scripts": actual["scripts"] == EXPECTED["scripts"],
        "graph": actual["graph"] == EXPECTED["graph"] and graph["nodes"] == graph["reachable"] == 50
                 and graph["legalRoutes"] == 9 and not graph["problems"] and not graph["unreachable"],
    }
    differences = {}
    for key in sorted(actual["checks"].keys() | EXPECTED["checks"].keys()):
        previous, observed = EXPECTED["checks"].get(key), actual["checks"].get(key)
        comparisons[key] = previous == observed
        if not comparisons[key]:
            differences[key] = {"baseline": previous, "current": observed}
    return {"matched": comparisons, "differences": differences}


def run():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--control", action="store_true", help="Replay the sealed ZIP instead of the current build")
    args = parser.parse_args()
    base = ROOT / "tmp" / "baseline-runs"
    base.mkdir(parents=True, exist_ok=True)
    out = Path(tempfile.mkdtemp(dir=base, prefix="run-"))
    print("Evidence", out, flush=True)
    report = {"python": platform.python_version(), "os": platform.platform(), "failures": []}
    with tempfile.TemporaryDirectory(prefix="astra-copy-", dir=base) as work:
        game = Path(work)
        source = copy_source(game, args.control)
        dump(out/"source.json", source)
        report["id"] = source["id"]
        if source["changes"] or source["id"] != CONTROL["id"]:
            report["failures"].append("File fingerprint drift. See source.json.")
        try:
            report["node"] = subprocess.check_output(["node", "--version"], text=True).strip()
            subprocess.run(["node", str(HERE/"simulate.cjs"), str(game), str(out/"logic")], check=True)
            actual = json.loads((out / "logic/baseline.json").read_bytes())
            graph = json.loads((out / "logic/graph.json").read_bytes())
            report["logic"] = regression(actual, graph)
            if not all(report["logic"]["matched"].values()):
                report["failures"].append("Simulation or graph drift. See logic.")
            report["inventory"] = inventory(game, out, graph)
            if report["inventory"]["missingPanels"]:
                report["failures"].append("Missing story art")
        except Exception:
            report["failures"].append(traceback.format_exc())
        try:
            from browser_checks import run_browser
            report["browser"] = run_browser(game, out / "browser")
            if any(status != "PASS" for status in report["browser"].values()):
                report["failures"].append("One or more browser checks failed. See browser/*.json.")
        except Exception:
            report["failures"].append(traceback.format_exc())
    report["status"] = "PASS" if not report["failures"] else "FAILED"
    dump(out / "report.json", report)
    print(report["status"], *report["failures"], sep="\n")
    return int(bool(report["failures"]))


if __name__ == "__main__":
    sys.exit(run())
