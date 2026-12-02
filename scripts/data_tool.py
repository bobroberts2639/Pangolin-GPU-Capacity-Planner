#!/usr/bin/env python3
"""Pangolin GPU Planner – data tool.

Maintains ``js/data.js`` (the single source of truth for models, GPUs, benchmarks and
assumptions) and ``js/glossary.js``.

Usage::

    python scripts/data_tool.py validate              # schema + sanity checks (used in CI)
    python scripts/data_tool.py stale [--months 6]    # list entries not checked recently
    python scripts/data_tool.py export-csv [DIR]      # models.csv, gpus.csv, benchmarks.csv (edit in a spreadsheet)
    python scripts/data_tool.py import-csv [DIR]      # write the CSVs back into js/data.js
    python scripts/data_tool.py format                # re-write js/data.js in the standard layout
    python scripts/data_tool.py glossary-md           # regenerate docs/GLOSSARY.md from js/glossary.js

Exit code is non-zero when validation fails.
"""
from __future__ import annotations

import csv
import json
import re
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_JS = ROOT / "js" / "data.js"
GLOSSARY_JS = ROOT / "js" / "glossary.js"
MARK = "window.PLANNER_DATA ="
GMARK = "window.PLANNER_GLOSSARY ="

HEADER = (
    "/* Pangolin GPU Planner – shared data & assumptions (single source of truth).\n"
    " * Used by the web app (index.html) AND the Python engine / notebook (python/pangolin_planner.py).\n"
    " * Everything after 'window.PLANNER_DATA =' up to the final ';' must stay STRICT JSON so Python can parse it.\n"
    " * Edit by hand or with scripts/data_tool.py (CSV export/import, validation). Every model, GPU and benchmark\n"
    " * carries a source ('src') and the month it was last checked ('checked'). Prices are rough indicative USD\n"
    " * ranges – see the cost caveat. Fields are documented in README.md#data-model.\n */\n"
)

FORMS = {"PCIe", "SXM", "OAM", "NVL72"}
COOLING = {"air", "liquid"}
PRECS = {"FP32", "FP16", "FP8", "FP4"}


# ----------------------------------------------------------------------------- io
def _parse(text: str, mark: str) -> dict:
    k = text.index("\n" + mark) + 1 + len(mark)
    return json.loads(text[k: text.rindex(";")])


def load(path: Path = DATA_JS) -> dict:
    return _parse(path.read_text(encoding="utf-8"), MARK)


def load_glossary(path: Path = GLOSSARY_JS) -> dict:
    return _parse(path.read_text(encoding="utf-8"), GMARK)


def dumps(data: dict) -> str:
    """Pretty JSON with one model / GPU / benchmark per line (diff-friendly)."""
    out = ["{"]
    keys = list(data.keys())
    for i, k in enumerate(keys):
        v = data[k]
        comma = "," if i < len(keys) - 1 else ""
        if isinstance(v, list) and v and isinstance(v[0], dict):
            out.append(f'  "{k}": [')
            for j, item in enumerate(v):
                out.append("    " + json.dumps(item, ensure_ascii=False, separators=(", ", ": ")) + ("," if j < len(v) - 1 else ""))
            out.append("  ]" + comma)
        else:
            body = json.dumps(v, ensure_ascii=False, indent=2)
            body = body.replace("\n", "\n  ")
            out.append(f'  "{k}": {body}{comma}')
    out.append("}")
    return "\n".join(out)


def save(data: dict, path: Path = DATA_JS) -> None:
    path.write_text(HEADER + MARK + " " + dumps(data) + ";\n", encoding="utf-8")


# ----------------------------------------------------------------------------- validation
def validate(data: dict) -> list[str]:
    errs: list[str] = []
    e = errs.append
    for key in ("version", "dataDate", "constants", "bytesPerParam", "kvBytes", "models", "gpus", "benchmarks",
                "calibration", "facility", "network", "maxGpusPerServer", "serverBaseCostPer8"):
        if key not in data:
            e(f"missing top-level key '{key}'")
    ids = set()
    month = re.compile(r"^\d{4}-\d{2}$")
    for m in data.get("models", []):
        tag = f"model {m.get('id')}"
        for f in ("id", "name", "total", "active", "kv", "open", "src", "checked"):
            if f not in m:
                e(f"{tag}: missing '{f}'")
        if m.get("id") in ids:
            e(f"{tag}: duplicate id")
        ids.add(m.get("id"))
        if not (0 < m.get("active", 0) <= m.get("total", 0)):
            e(f"{tag}: need 0 < active <= total")
        if m.get("kv", -1) < 0 or m.get("state", 0) < 0:
            e(f"{tag}: kv/state must be >= 0")
        if "checked" in m and not month.match(str(m["checked"])):
            e(f"{tag}: 'checked' must be YYYY-MM")
    gids = set()
    for g in data.get("gpus", []):
        tag = f"gpu {g.get('id')}"
        for f in ("id", "name", "vendor", "arch", "family", "form", "mem", "bw", "fp16", "fp8", "fp4", "fp32", "tdp",
                  "fp8native", "price", "chassis", "src", "checked"):
            if f not in g:
                e(f"{tag}: missing '{f}'")
        if g.get("id") in gids or g.get("id") in ids:
            e(f"{tag}: duplicate id")
        gids.add(g.get("id"))
        if g.get("form") not in FORMS:
            e(f"{tag}: form must be one of {sorted(FORMS)}")
        for f in ("mem", "bw", "fp16", "fp8", "fp32", "tdp"):
            if not (isinstance(g.get(f), (int, float)) and g.get(f, 0) > 0):
                e(f"{tag}: '{f}' must be a positive number")
        p = g.get("price", [])
        if not (isinstance(p, list) and len(p) == 2 and 0 < p[0] <= p[1]):
            e(f"{tag}: price must be [low, high] with 0 < low <= high")
        c = g.get("chassis", {})
        for f in ("u", "gpus", "kw", "kg", "cooling", "nic"):
            if f not in c:
                e(f"{tag}: chassis missing '{f}'")
        if c.get("cooling") not in COOLING:
            e(f"{tag}: chassis.cooling must be air or liquid")
        if "checked" in g and not month.match(str(g["checked"])):
            e(f"{tag}: 'checked' must be YYYY-MM")
    for b in data.get("benchmarks", []):
        tag = f"benchmark {b.get('id')}"
        for f in ("id", "model", "gpu", "prec", "isl", "osl", "measured", "source", "date"):
            if f not in b:
                e(f"{tag}: missing '{f}'")
        if b.get("model") not in ids:
            e(f"{tag}: unknown model '{b.get('model')}'")
        if b.get("gpu") not in gids:
            e(f"{tag}: unknown gpu '{b.get('gpu')}'")
        if b.get("prec") not in PRECS:
            e(f"{tag}: prec must be one of {sorted(PRECS)}")
        if not b.get("measured", 0) > 0:
            e(f"{tag}: measured must be > 0")
    fam = data.get("calibration", {}).get("familyReference", {})
    for g in data.get("gpus", []):
        if g.get("family") not in fam:
            e(f"gpu {g.get('id')}: family '{g.get('family')}' has no entry in calibration.familyReference")
    return errs


def stale(data: dict, months: int = 6) -> list[str]:
    today = date.today()
    out = []
    for kind in ("models", "gpus"):
        for x in data[kind]:
            y, m = (int(v) for v in str(x.get("checked", "1970-01")).split("-"))
            age = (today.year - y) * 12 + today.month - m
            if age >= months:
                out.append(f"{kind[:-1]} {x['id']}: last checked {x.get('checked')} ({age} months ago)")
    return out


# ----------------------------------------------------------------------------- csv
MODEL_COLS = ["id", "name", "total", "active", "kv", "state", "open", "est", "kvEst", "stateEst", "src", "checked", "note"]
GPU_COLS = ["id", "name", "vendor", "arch", "family", "form", "mem", "memRaw", "bw", "fp16", "fp8", "fp4", "fp32", "tdp",
            "fp8native", "prelim", "price_low", "price_high", "chassis_u", "chassis_gpus", "chassis_kw", "chassis_kg",
            "chassis_cooling", "chassis_nic", "src", "checked", "note"]
BENCH_COLS = ["id", "model", "gpu", "prec", "scenario", "isl", "osl", "measured", "source", "url", "date", "note"]


def _num(v):
    if v in ("", None):
        return None
    if v in ("true", "True", "TRUE"):
        return True
    if v in ("false", "False", "FALSE"):
        return False
    try:
        f = float(v)
        return int(f) if f.is_integer() and "." not in str(v) else f
    except ValueError:
        return v


def export_csv(data: dict, folder: Path) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    with open(folder / "models.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, MODEL_COLS); w.writeheader()
        for m in data["models"]:
            w.writerow({k: m.get(k, "") for k in MODEL_COLS})
    with open(folder / "gpus.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, GPU_COLS); w.writeheader()
        for g in data["gpus"]:
            row = {k: g.get(k, "") for k in GPU_COLS}
            row["price_low"], row["price_high"] = g["price"]
            for k in ("u", "gpus", "kw", "kg", "cooling", "nic"):
                row["chassis_" + k] = g["chassis"][k]
            w.writerow(row)
    with open(folder / "benchmarks.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, BENCH_COLS); w.writeheader()
        for b in data["benchmarks"]:
            w.writerow({k: b.get(k, "") for k in BENCH_COLS})


def import_csv(data: dict, folder: Path) -> dict:
    def rows(name):
        with open(folder / name, newline="", encoding="utf-8") as f:
            return list(csv.DictReader(f))
    models = []
    for r in rows("models.csv"):
        m = {k: (_num(v) if k not in ("id", "name", "src", "checked", "note") else v) for k, v in r.items() if v not in ("", None)}
        models.append(m)
    gpus = []
    for r in rows("gpus.csv"):
        g = {k: (_num(v) if k not in ("id", "name", "vendor", "arch", "family", "form", "src", "checked", "note") else v)
             for k, v in r.items() if v not in ("", None) and not k.startswith(("price_", "chassis_"))}
        g["price"] = [_num(r["price_low"]), _num(r["price_high"])]
        g["chassis"] = {k: (_num(r["chassis_" + k]) if k != "cooling" else r["chassis_" + k]) for k in ("u", "gpus", "kw", "kg", "cooling", "nic")}
        gpus.append(g)
    benches = [{k: (_num(v) if k in ("isl", "osl", "measured") else v) for k, v in r.items() if v not in ("", None)}
               for r in rows("benchmarks.csv")]
    data = dict(data)
    data["models"], data["gpus"], data["benchmarks"] = models, gpus, benches
    return data


# ----------------------------------------------------------------------------- glossary
def glossary_md(gl: dict) -> str:
    lines = ["# Glossary", "", "Plain-English explanations of the technical terms used in Pangolin GPU Planner.",
             "This file is generated from `js/glossary.js` (the same text the app shows in its \"explain this\" tips):",
             "`python scripts/data_tool.py glossary-md`.", ""]
    for key in sorted(gl, key=lambda k: gl[k]["term"].lower()):
        lines += [f"**{gl[key]['term']}** – {gl[key]['text']}", ""]
    return "\n".join(lines)


def main(argv: list[str]) -> int:
    cmd = argv[1] if len(argv) > 1 else "validate"
    data = load()
    if cmd == "validate":
        errs = validate(data)
        for x in errs:
            print("ERROR:", x)
        gl = load_glossary()
        print(f"{len(data['models'])} models, {len(data['gpus'])} GPUs, {len(data['benchmarks'])} benchmarks, "
              f"{len(gl)} glossary terms – {'OK' if not errs else str(len(errs)) + ' error(s)'}")
        return 1 if errs else 0
    if cmd == "stale":
        months = int(argv[argv.index("--months") + 1]) if "--months" in argv else 6
        s = stale(data, months)
        print("\n".join(s) if s else f"Nothing older than {months} months.")
        return 0
    if cmd == "export-csv":
        folder = Path(argv[2]) if len(argv) > 2 else ROOT / "data"
        export_csv(data, folder); print("Wrote", folder / "models.csv", folder / "gpus.csv", folder / "benchmarks.csv")
        return 0
    if cmd == "import-csv":
        folder = Path(argv[2]) if len(argv) > 2 else ROOT / "data"
        new = import_csv(data, folder)
        errs = validate(new)
        if errs:
            print("Not written – fix these first:\n" + "\n".join(errs)); return 1
        save(new); print("Updated", DATA_JS); return 0
    if cmd == "format":
        save(data); print("Re-formatted", DATA_JS); return 0
    if cmd == "glossary-md":
        p = ROOT / "docs" / "GLOSSARY.md"
        p.write_text(glossary_md(load_glossary()) + "\n", encoding="utf-8"); print("Wrote", p); return 0
    print(__doc__); return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv))
