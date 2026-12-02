"""The Python engine must give the same answers as the web app's JavaScript engine (js/engine.js).

Runs randomised scenarios through both (JavaScript via Node.js) and compares every GPU's result:
GPU/server/rack counts, power, speed, TTFT, host RAM, costs, limiting factor, calibration factor,
network counts, the full parts list and the ranking. Skipped when Node.js is not installed.
"""
import json
import math
import random
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "python"))
import pangolin_planner as pp  # noqa: E402

NODE = shutil.which("node")


def _rand_inputs(n, seed=11):
    rnd = random.Random(seed)
    D = pp.DATA
    out = []
    for _ in range(n):
        g = rnd.choice(D["gpus"])["id"]
        out.append(pp.default_inputs(
            model=rnd.choice(D["models"])["id"], prec=rnd.choice(["FP16", "FP8", "FP4", "FP32"]),
            isl=rnd.choice([0, 128, 1024, 4096, 8192]), osl=rnd.choice([0, 128, 512, 1024, 2048]),
            users=rnd.choice([1, 10, 100, 1000, 25000, 1_000_000, 10_000_000]), tps=rnd.choice([0, 10, 20, 50, 100]),
            ttft=rnd.choice([0, 0, 200, 500, 2000]), peak=rnd.choice([1, 1.5, 2]), gpu=g, util=rnd.choice([70, 90, 100]),
            gps=rnd.choice([1, 2, 4, 8, 72]), redund=rnd.choice(["none", "n1", "n2", "p10", "p20", "2n"]),
            rankBy=rnd.choice(["servers", "power", "cost", "gpus"]), calib=rnd.choice([True, True, False]),
            infra={"rackU": rnd.choice([42, 48, 52]), "cooling": rnd.choice(["auto", "air", "rdhx", "liquid"]),
                   "fabric": rnd.choice(["auto", "always", "never"]), "oversub": rnd.choice([1, 2, 3]),
                   "fabricType": rnd.choice(["ib", "eth"]),
                   "comps": {k: rnd.choice([True, True, False]) for k in ("frontend", "mgmt", "optics", "pdu", "blanking")}},
            cost={"kwh": rnd.choice([0.08, 0.12, 0.2]), "years": rnd.choice([1, 3, 5]), "util": rnd.choice([25, 50, 90]),
                  "maint": 10, "gpu": g, "plo": 0, "phi": 0}))
    return out


def _f(v):
    return None if v is None or (isinstance(v, float) and not math.isfinite(v)) else v


def _close(a, b):
    if a is None or b is None:
        return a is None and b is None
    return abs(a - b) <= 1e-6 * max(1, abs(a), abs(b))


@pytest.mark.skipif(NODE is None, reason="Node.js not installed")
def test_js_and_python_engines_agree():
    inputs = _rand_inputs(60)
    js = json.loads(subprocess.run([NODE, str(ROOT / "tests" / "parity_node.js")], input=json.dumps(inputs),
                                   capture_output=True, text=True, check=True).stdout)
    bad = []
    for inp, j in zip(inputs, js):
        R = pp.compute_all(inp)
        py = {r["gpu"]["id"]: r for r in R["all"]}
        for a in j["all"]:
            r = py[a["id"]]
            I = r.get("infra")
            pairs = [("gpus", _f(r["gpus"])), ("servers", _f(r["servers"])), ("kw", _f(r["facKW"])), ("tps", _f(r["perUserTps"])),
                     ("ttft", _f(r.get("ttft"))), ("host", _f(r.get("hostRecGB"))), ("cf", r["calFactor"]),
                     ("cap", r["cost"]["capLo"] if r["cost"] else None), ("tco", r["cost"]["tcoHi"] if r["cost"] else None),
                     ("racks", I["totalRacks"] if I else None), ("perRack", I["perRack"] if I else None),
                     ("leaves", I["fabric"]["leaves"] if I else None), ("spines", I["fabric"]["spines"] if I else None),
                     ("xcvr", I["fabric"]["transceivers"] if I else None), ("warn", len(I["warnings"]) if I else None)]
            for k, pv in pairs:
                if not _close(a[k], pv):
                    bad.append((inp["model"], a["id"], k, a[k], pv))
            if a["limit"] != r["limit"]:
                bad.append((inp["model"], a["id"], "limit", a["limit"], r["limit"]))
            pparts = "|".join(f"{p['item']}={p['qty']}" for p in I["parts"]) if I else None
            if a["parts"] is not None and pparts is not None:
                if a["parts"] != pparts:
                    bad.append((inp["model"], a["id"], "parts", a["parts"], pparts))
            elif a["parts"] != pparts:
                bad.append((inp["model"], a["id"], "parts", a["parts"], pparts))
        if j["ranked"] != [r["gpu"]["id"] for r in R["ranked"]]:
            bad.append((inp["model"], "ranking"))
    assert not bad, f"{len(bad)} mismatches, e.g. {bad[:5]}"
