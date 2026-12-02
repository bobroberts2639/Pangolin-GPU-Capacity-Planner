"""
Pangolin GPU Planner – Python estimation engine
===============================================

A faithful Python port of the web app's estimation engine (``js/engine.js``: ``estimate()``,
``offlineTps()``, ``calibrationFactors()``, ``infra()``, ``costEst()`` and ``computeAll()``).
It reads the **same** data file as the web app (``js/data.js``), so both always use identical
models, GPUs, benchmarks and assumptions. ``tests/test_parity.py`` checks the two agree.

Inputs use the same dictionary format as the web app's scenarios, so a
``pangolin-gpu-planner-scenarios.json`` file exported from the browser can be loaded with
:func:`load_scenarios` (custom models/GPUs included) and estimated here.

Quick start::

    import pangolin_planner as pp
    inp = pp.default_inputs(model="llama31-8b", gpu="h100", users=500, ttft=500)
    result = pp.compute_all(inp)
    print(result["best"]["gpu"]["name"], result["best"]["gpus"])
    pp.comparison_table(result)        # pandas DataFrame of all GPUs
    pp.parts_table(result["sel"])      # infrastructure parts list for the selected GPU
    pp.calibration_table()             # modelled vs measured benchmark results

Cost figures are ROUGH, INDICATIVE RANGES ONLY – see ``COST_CAVEAT``.
"""
from __future__ import annotations

import json
import math
from copy import deepcopy
from pathlib import Path
from typing import Any, Iterable

__version__ = "3.0.0"

INF = float("inf")
NAN = float("nan")
COST_CAVEAT = (
    "CAVEAT EMPTOR: cost figures are rough indicative ranges for early budgeting and relative "
    "comparison only. They are not quotes and may be wrong by ±30–50% or more. GPU, server, network "
    "and energy prices change quickly and vary with supplier, volume, contract terms, region, "
    "configuration and availability. Excluded: facility build-out, cooling plant, software licences, "
    "staffing, taxes, financing."
)
DRAWING_CAVEAT = "Planning drawing – not for construction. Facility and network engineers must design the final layout."

_DEFAULT_DATA = Path(__file__).resolve().parent.parent / "js" / "data.js"
_MARKER = "window.PLANNER_DATA ="


# --------------------------------------------------------------------------- data
def load_data(path: str | Path | None = None) -> dict:
    """Load the shared data file (``js/data.js``) used by the web app."""
    text = Path(path or _DEFAULT_DATA).read_text(encoding="utf-8")
    start = text.index("\n" + _MARKER) + 1 + len(_MARKER)   # the marker at the start of a line
    return json.loads(text[start: text.rindex(";")])


DATA = load_data()


def default_infra(data: dict = None) -> dict:
    d = data or DATA
    return {"rackU": d["facility"]["defaultRackU"], "cooling": "auto", "capKW": 0, "racksPerRow": d["facility"]["racksPerRow"],
            "fabric": "auto", "oversub": 1, "linkGbps": 0, "fabricType": "ib",
            "comps": {"frontend": True, "mgmt": True, "optics": True, "pdu": True, "blanking": True}}


def infra_of(inp: dict, data: dict = None) -> dict:
    base = default_infra(data)
    i = inp.get("infra") or {}
    out = {**base, **i}
    out["comps"] = {**base["comps"], **(i.get("comps") or {})}
    return out


def _model(mid: str, data: dict = None) -> dict:
    for m in (data or DATA)["models"]:
        if m["id"] == mid:
            return m
    raise KeyError(f"Unknown model id '{mid}'. Valid ids: {[m['id'] for m in (data or DATA)['models']]}")


def _gpu(gid: str, data: dict = None) -> dict:
    for g in (data or DATA)["gpus"]:
        if g["id"] == gid:
            return g
    raise KeyError(f"Unknown GPU id '{gid}'. Valid ids: {[g['id'] for g in (data or DATA)['gpus']]}")


def default_inputs(**overrides: Any) -> dict:
    """Return an inputs dict with the web app's defaults, optionally overridden.

    Keys: model, ov (total/active/kv/state overrides), prec (FP32/FP16/FP8/FP4), usecase, isl, osl,
    users, tps (tokens/s per user), ttft (max time to first token in ms, 0 = no limit), peak, gpu, util,
    gps, redund (none/n1/n2/p10/p20/2n), rankBy (servers/power/cost/gpus), calib (True = benchmark
    calibration), infra (rackU, cooling, capKW, racksPerRow, fabric, oversub, linkGbps, fabricType, comps),
    cost (kwh/years/util/maint/plo/phi/gpu).
    """
    inp = {"model": "llama31-8b", "ov": {}, "prec": "FP16", "usecase": "custom", "isl": 1024, "osl": 1024,
           "users": 100, "tps": 20, "ttft": 0, "peak": 1, "gpu": "h100", "util": 100, "gps": 2, "redund": "none",
           "rankBy": "servers", "calib": True, "infra": default_infra(),
           "cost": {"kwh": 0.12, "years": 3, "util": 50, "maint": 10}}
    cost = overrides.pop("cost", None)
    infra = overrides.pop("infra", None)
    inp.update(overrides)
    if cost:
        inp["cost"] = {**inp["cost"], **cost}
    if infra:
        comps = infra.pop("comps", None)
        inp["infra"] = {**inp["infra"], **infra}
        if comps:
            inp["infra"]["comps"] = {**inp["infra"]["comps"], **comps}
    return inp


def add_custom(models: list[dict] | None = None, gpus: list[dict] | None = None, data: dict = None) -> None:
    """Add user-supplied models/GPUs (same fields as js/data.js, as exported by the web app)."""
    d = data or DATA
    for kind, items in (("models", models or []), ("gpus", gpus or [])):
        for x in items:
            x = {**x, "custom": True}
            d[kind] = [y for y in d[kind] if y["id"] != x["id"]] + [x]
    reset_calibration()


def load_scenarios(path: str | Path) -> list[dict]:
    """Load scenarios exported from the web app (``Export scenarios (.json)``), including any custom models/GPUs."""
    d = json.loads(Path(path).read_text(encoding="utf-8"))
    if isinstance(d, dict) and d.get("custom"):
        add_custom(d["custom"].get("models"), d["custom"].get("gpus"))
    return d["scenarios"] if isinstance(d, dict) else d


def model_from(inp: dict, data: dict = None) -> dict:
    """Built-in model record with any overrides from ``inp['ov']`` applied."""
    base = _model(inp["model"], data)
    m = dict(base)
    o = inp.get("ov") or {}
    g = lambda k: o.get(k) if o.get(k) is not None else None
    if (g("total") or 0) > 0:
        m["total"] = o["total"]
    if (g("active") or 0) > 0:
        m["active"] = min(o["active"], m["total"])
    if g("kv") is not None and o["kv"] >= 0:
        m["kv"] = o["kv"]
    if g("state") is not None and o["state"] >= 0:
        m["state"] = o["state"]
    m["edited"] = any((o.get(k) or 0) > 0 and abs(o[k] - base[k]) > 1e-9 for k in ("total", "active", "kv")) or (
        o.get("state") is not None and o["state"] >= 0 and abs(o["state"] - (base.get("state") or 0)) > 1e-9)
    return m


# --------------------------------------------------------------------------- helpers
def _next_pow2(n: float) -> int:
    p = 1
    while p < n:
        p *= 2
    return p


def _ram_step(gb: float, data: dict) -> float:
    for x in data["ramSteps"]:
        if x >= gb:
            return x
    return math.ceil(gb / 4096) * 4096


def tflops_for(g: dict, prec: str) -> float:
    if prec == "FP32":
        return g["fp32"]
    if prec == "FP8":
        return g["fp8"]
    if prec == "FP4":
        return g.get("fp4") or (g["fp8"] if g.get("fp8native") else g["fp16"])
    return g["fp16"]


# --------------------------------------------------------------------------- calibration
def offline_tps(m: dict, g: dict, prec: str, isl: float, osl: float, data: dict = None) -> float:
    """Theoretical max output tokens/s per GPU for an offline run (no calibration). Mirrors ``offlineTps()``."""
    d = data or DATA
    C, CAL = d["constants"], d["calibration"]
    usable = g["mem"] * CAL["offlineUtil"]
    W = m["total"] * d["bytesPerParam"][prec]
    kvu = m["kv"] * 1024 * (d["kvBytes"][prec] / 2) * (isl + osl) / 1e9 + (m.get("state") or 0) / 1000
    F = tflops_for(g, prec) * 1e12
    c_per_tok = 2 * m["active"] * 1e9 * (1 / C["mfuDecode"] + ((isl / osl) if osl > 0 else 0) / C["mfuPrefill"])
    rep0 = _next_pow2(math.ceil(W * 1.1 / usable)) if W * 1.1 > usable else 1
    frac = m["active"] / m["total"]
    best = 0.0
    for rp in (rep0, rep0 * 2, rep0 * 4):
        if rp > 8 and g["form"] != "NVL72":
            continue
        bmax = (rp * usable - W * 1.1) / (kvu * 1.1)
        if bmax < 1:
            continue
        w_read = W * (1 - (1 - frac) ** bmax)
        t_bw = bmax * rp * g["bw"] * C["bwEff"] / (w_read + kvu * bmax)
        t_c = rp * F / c_per_tok
        t = min(t_bw, t_c) / rp
        if t > best:
            best = t
    return best


_CAL_CACHE: dict | None = None


def reset_calibration() -> None:
    global _CAL_CACHE
    _CAL_CACHE = None


def calibration_factors(data: dict = None) -> dict:
    """Per-GPU compute-efficiency factors from published benchmarks. Mirrors ``calibrationFactors()``."""
    global _CAL_CACHE
    if data is None and _CAL_CACHE is not None:
        return _CAL_CACHE
    d = data or DATA
    lo, hi = d["calibration"]["clamp"]
    per, rows = {}, []
    for b in d["benchmarks"]:
        m = next((x for x in d["models"] if x["id"] == b["model"]), None)
        g = next((x for x in d["gpus"] if x["id"] == b["gpu"]), None)
        if not m or not g:
            continue
        modelled = offline_tps(m, g, b["prec"], b["isl"], b["osl"], d)
        if not modelled > 0:
            continue
        ratio = b["measured"] / modelled
        rows.append({**b, "modelled": modelled, "ratio": ratio})
        per.setdefault(g["id"], []).append(ratio)
    measured = {}
    for gid, r in per.items():
        gm = math.exp(sum(math.log(x) for x in r) / len(r))
        measured[gid] = min(hi, max(lo, gm))
    vals = sorted(measured.values())
    n = len(vals)
    median = (vals[(n - 1) // 2] if n % 2 else (vals[n // 2 - 1] + vals[n // 2]) / 2) if n else 1
    factors = {}
    fam = d["calibration"].get("familyReference") or {}
    for g in d["gpus"]:
        if g["id"] in measured:
            factors[g["id"]] = {"factor": measured[g["id"]], "basis": "measured", "ref": g["id"], "n": len(per[g["id"]])}
        else:
            ref = fam.get(g.get("family"))
            if ref and ref in measured:
                factors[g["id"]] = {"factor": measured[ref], "basis": "family", "ref": ref, "n": 0}
            else:
                factors[g["id"]] = {"factor": median, "basis": "default", "ref": None, "n": 0}
    out = {"factors": factors, "rows": rows, "median": median}
    if data is None:
        _CAL_CACHE = out
    return out


# --------------------------------------------------------------------------- engine
def _infeasible(res: dict, why: str) -> dict:
    res.update(dict(infeasible=True, limit=why, gpus=INF, baseGpus=INF, spareGpus=0, replicas=NAN, servers=INF,
                    facKW=INF, gpuKW=INF, itKW=INF, aggTps=NAN, memUsedGB=NAN, memAvailGB=NAN, fitsServer=False,
                    totalGpuMemRaw=NAN, totalTflops=NAN, hostRecGB=NAN, hostMinGB=NAN, infra=None))
    if not (isinstance(res.get("perUserTps"), (int, float)) and math.isfinite(res["perUserTps"])):
        res["perUserTps"] = NAN
    if not (isinstance(res.get("ttft"), (int, float)) and math.isfinite(res["ttft"])):
        res["ttft"] = NAN
    return res


def estimate(m: dict, g: dict, inp0: dict, data: dict = None) -> dict:
    """Estimate one model/workload on one GPU type. Mirrors ``estimate()`` in js/engine.js."""
    d = data or DATA
    C = d["constants"]
    max_ps = d["maxGpusPerServer"].get(g["form"], 8)
    inp = {**inp0, "gps": max(1, min(inp0.get("gps") or 1, max_ps))}
    users = math.ceil(inp["users"] * (inp.get("peak") or 1))
    tps = inp.get("tps") or 0
    prec = inp["prec"]
    bpp = d["bytesPerParam"][prec]
    tflops = tflops_for(g, prec)
    cf = 1 if inp0.get("calib") is False else calibration_factors(data)["factors"][g["id"]]["factor"]
    F = tflops * 1e12 * cf
    usable = g["mem"] * inp["util"] / 100
    weights = m["total"] * bpp
    active_gb = m["active"] * bpp
    kv_tok_b = m["kv"] * 1024 * (d["kvBytes"][prec] / 2)
    ctx = inp["isl"] + inp["osl"]
    state_gb = (m.get("state") or 0) / 1000
    kv_user = kv_tok_b * ctx / 1e9 + state_gb
    kv_total = kv_user * users
    pre = inp["isl"] / inp["osl"] if inp["osl"] > 0 else 0
    c_per_tok = 2 * m["active"] * 1e9 * (1 / C["mfuDecode"] + pre / C["mfuPrefill"])
    ttft_t = (inp.get("ttft") or 0) / 1000

    def ttft_base(r):
        return 2 * m["active"] * 1e9 * inp["isl"] / (r * F * C["mfuPrefill"]) if inp["isl"] > 0 else 0

    res = dict(gpu=g, gps=inp["gps"], gpsCapped=inp["gps"] < (inp0.get("gps") or 1), users=users, tflops=tflops,
               calFactor=cf, usable=usable, weightsGB=weights, activeGB=active_gb, kvTokB=kv_tok_b, stateGB=state_gb,
               kvUserGB=kv_user, kvTotalGB=kv_total, ctx=ctx, ttftTarget=inp.get("ttft") or 0, infeasible=False)
    if usable <= 0:
        return _infeasible(res, "Memory utilisation is 0%")

    ovh = 1 + C["overhead"]
    rep = _next_pow2(math.ceil((weights * ovh + kv_user * ovh) / usable))

    def speed_at1(r):
        return min(r * g["bw"] * C["bwEff"] / (active_gb + kv_user), r * F / c_per_tok)

    while ((tps > 0 and speed_at1(rep) < tps) or (ttft_t > 0 and ttft_base(rep) > ttft_t)) and rep < 64:
        rep *= 2
    if rep > inp["gps"] and inp["gps"] > 0:
        rep = math.ceil(rep / inp["gps"]) * inp["gps"]
    res["rep"] = rep
    if tps > 0 and speed_at1(rep) < tps:
        res["perUserTps"] = speed_at1(rep)
        return _infeasible(res, f"Cannot reach {_jsnum(tps)} tok/s per user")
    if ttft_t > 0 and ttft_base(rep) > ttft_t:
        res["ttft"] = ttft_base(rep)
        return _infeasible(res, f"Cannot reach {_jsnum(inp['ttft'])} ms time to first token")

    frac = m["active"] / m["total"]
    mem_need_total = kv_total * ovh
    comp_need = users * tps * c_per_tok / F if tps > 0 else 0

    def solve(rp):
        c = comp_need / rp
        R = max(1, math.floor(min(mem_need_total / (rp * usable), c if c else INF) * 0.5))
        limit = "Memory capacity"
        while R <= users:
            b = users / R
            ok = True
            if rp * usable < weights * ovh + kv_user * b * ovh:
                limit, ok = "Memory capacity", False
            elif tps > 0:
                w_read = weights * (1 - (1 - frac) ** max(1, b))
                if rp * g["bw"] * C["bwEff"] / (w_read + kv_user * b) < tps:
                    limit, ok = "Memory bandwidth (token speed)", False
                elif b * tps * c_per_tok > rp * F:
                    limit, ok = "Compute (TFLOPS)", False
            if ok and ttft_t > 0:
                rho = b * tps * c_per_tok / (rp * F) if tps > 0 else 0
                if ttft_base(rp) / max(0.05, 1 - rho) > ttft_t:
                    limit, ok = "Time to first token", False
            if ok:
                break
            R = R + 1 if R < 64 else min(math.ceil(R * 1.02), max(R + 1, users))
        R = min(R, users)
        return dict(rep=rp, R=R, gpus=R * rp,
                    limit="Model weights (minimum footprint)" if (R == 1 and limit == "Memory capacity") else limit)

    best = solve(rep)
    rp = rep
    for _ in range(4):
        rp = rp * 2 if rp < inp["gps"] else rp + max(inp["gps"], 1)
        if rp > inp["gps"] and rep <= inp["gps"]:
            break
        s = solve(rp)
        if s["gpus"] < best["gpus"]:
            best = s

    res.update(rep=best["rep"], replicas=best["R"], baseGpus=best["gpus"], limit=best["limit"])
    b = users / res["replicas"]
    w_read = weights * (1 - (1 - frac) ** max(1, b))
    bw_tps = res["rep"] * g["bw"] * C["bwEff"] / (w_read + kv_user * b)
    comp_user = (res["rep"] * F / c_per_tok) / max(1, b)
    res["perUserTps"] = min(bw_tps, comp_user)
    res["aggTps"] = res["perUserTps"] * users
    rho = b * (tps if tps > 0 else res["perUserTps"]) * c_per_tok / (res["rep"] * F)
    res["ttftIdle"] = ttft_base(res["rep"])
    res["ttft"] = res["ttftIdle"] / max(0.05, 1 - min(1, rho))
    res["memUsedGB"] = res["replicas"] * weights * ovh + kv_total * ovh
    per = max(res["rep"], inp["gps"] or 1)
    rr = lambda n: math.ceil(n / res["rep"]) * res["rep"]
    spare = {"none": 0, "n1": rr(per), "n2": rr(2 * per), "p10": rr(max(1, res["baseGpus"] * 0.10)),
             "p20": rr(max(1, res["baseGpus"] * 0.20)), "2n": res["baseGpus"]}.get(inp.get("redund") or "none", 0)
    res["spareGpus"] = spare
    res["gpus"] = res["baseGpus"] + spare
    res["servers"] = math.ceil(res["gpus"] / inp["gps"]) if inp["gps"] > 0 else NAN
    res["memAvailGB"] = res["gpus"] * usable
    res["gpuKW"] = res["gpus"] * g["tdp"] / 1000
    res["fitsServer"] = res["rep"] <= inp["gps"]
    res["reqTflops"] = users * tps * 2 * m["active"] * 1e9 * (1 + pre) / 1e12 if tps > 0 else 0
    _infra(res, m, inp, d)
    _host_and_totals(res, m, inp, d)
    return res


def _jsnum(x):
    """Format numbers like JavaScript does (whole floats become ints)."""
    return int(x) if isinstance(x, float) and x.is_integer() else x


def _host_and_totals(res: dict, m: dict, inp: dict, d: dict) -> None:
    C, g = d["constants"], res["gpu"]
    raw = g.get("memRaw") or g["mem"]
    per_srv = min(inp["gps"] or 1, res["gpus"])
    res["gpuMemPerSrv"] = per_srv * raw
    res["totalGpuMemRaw"] = res["gpus"] * raw
    res["totalGpuMemUsable"] = res["gpus"] * res["usable"]
    res["totalBW"] = res["gpus"] * g["bw"] / 1000
    res["totalTflops"] = res["gpus"] * res["tflops"]
    res["totalTflops16"] = res["gpus"] * g["fp16"]
    res["totalTflops8"] = res["gpus"] * g["fp8"]
    res["totalTflops4"] = res["gpus"] * (g.get("fp4") or 0)
    res["totalTflops32"] = res["gpus"] * g["fp32"]
    res["computeUtil"] = res["reqTflops"] / res["totalTflops"] if res["reqTflops"] > 0 else 0
    if g["form"] == "NVL72":
        res["hostMinGB"] = res["hostRecGB"] = 240 * per_srv
        res["hostIntegrated"] = True
    else:
        cap = C["hostRamCapPer8"] * math.ceil(per_srv / 8)
        res["hostMinGB"] = max(128, _ram_step(res["gpuMemPerSrv"] * C["hostRamMin"], d))
        res["hostRecGB"] = max(256, res["hostMinGB"], min(cap, _ram_step(res["gpuMemPerSrv"] * C["hostRamRec"], d)))
    res["hostTotalRecGB"] = res["hostRecGB"] * res["servers"]
    res["cpuCores"] = max(16, per_srv * C["coresPerGPU"])


def _infra(res: dict, m: dict, inp: dict, d: dict) -> None:
    """Facility (racks, power, floor) and network estimate. Mirrors ``infra()`` in js/engine.js."""
    FAC, NET, C = d["facility"], d["network"], d["constants"]
    g, ch = res["gpu"], res["gpu"]["chassis"]
    I = infra_of(inp, d)
    cp = I["comps"]
    nvl = g["form"] == "NVL72"
    share = res["gps"] / ch["gpus"]
    rack_u = max(48, I["rackU"]) if nvl else I["rackU"]
    server_u = rack_u if nvl else max(1, math.ceil(ch["u"] * share))
    server_kw, server_kg = ch["kw"] * share, max(15, ch["kg"] * share)
    cooling = ("liquid" if ch["cooling"] == "liquid" else "air") if I["cooling"] == "auto" else I["cooling"]
    cap_kw = I["capKW"] if (I.get("capKW") or 0) > 0 else FAC["coolingCapKW"][cooling]
    rack_net_kw = (2 * NET["torKW"] if cp["frontend"] else 0) + (NET["mgmtKW"] if cp["mgmt"] else 0)
    reserved_u = (1 if cp["optics"] else 0) + (1 if cp["mgmt"] else 0) + (2 if cp["frontend"] else 0)
    warnings = []
    if nvl:
        per_rack, racks = 1, math.ceil(res["gpus"] / ch["gpus"])
        rack_kw, rack_kg, limit_by = ch["kw"] + rack_net_kw, ch["kg"] + reserved_u * FAC["deviceKg"], "rack-scale system"
        compute_kw = ch["kw"] * res["gpus"] / ch["gpus"]
        if rack_kw > cap_kw:
            warnings.append(f"Each NVL72 rack draws about {math.floor(rack_kw + 0.5)} kW, above the {_jsnum(cap_kw)} kW rack limit set for {cooling} cooling.")
    else:
        by_u = math.floor((rack_u - reserved_u) / server_u)
        by_kw = math.floor((cap_kw - rack_net_kw) / server_kw)
        per_rack = max(1, min(by_u, by_kw))
        limit_by = "power" if by_kw < by_u else "space"
        if by_kw < 1:
            warnings.append(f"One {g['name']} server (~{server_kw:.1f} kW) exceeds the {_jsnum(cap_kw)} kW rack limit for {cooling} cooling. Use rear-door or direct liquid cooling, or raise the limit.")
        if by_u < 1:
            warnings.append(f"A {server_u}U server does not fit a {rack_u}U rack with the selected network gear.")
        racks = math.ceil(res["servers"] / per_rack)
        rack_kw = per_rack * server_kw + rack_net_kw
        rack_kg = FAC["rackEmptyKg"] + per_rack * server_kg + reserved_u * FAC["deviceKg"]
        compute_kw = res["servers"] * server_kw
    if ch["cooling"] == "liquid" and cooling != "liquid":
        warnings.append(f"{g['name']} systems normally need direct liquid cooling; "
                        f"{'a rear-door heat exchanger' if cooling == 'rdhx' else 'air cooling'} is unlikely to be enough.")
    domain = ch["gpus"] if nvl else res["gps"]
    fabric_needed = I["fabric"] == "always" or (I["fabric"] == "auto" and res["rep"] > domain)
    link = I["linkGbps"] if (I.get("linkGbps") or 0) > 0 else ch["nic"]
    fab = dict(needed=fabric_needed, link=link, tiers=0, leaves=0, spines=0, supers=0, gpuLinks=0, leafSpineLinks=0,
               spineSuperLinks=0, transceivers=0, switches=0, kw=0, radix=0, down=0, up=0)
    if fabric_needed:
        sw_t = NET["switchTbpsFast"] if link >= 1600 else NET["switchTbps"]
        rx = min(128, math.floor(sw_t * 1000 / link))
        o = I.get("oversub") or 1
        down = math.floor(rx * o / (o + 1))
        up = rx - down
        E = res["gpus"]
        fab.update(radix=rx, down=down, up=up, gpuLinks=E)
        if E <= rx:
            fab.update(tiers=1, leaves=1)
        elif E <= down * rx:
            leaves = math.ceil(E / down)
            fab.update(tiers=2, leaves=leaves, leafSpineLinks=leaves * up, spines=math.ceil(leaves * up / rx))
        else:
            leaves = math.ceil(E / down)
            spines = math.ceil(leaves * up / (rx / 2))
            fab.update(tiers=3, leaves=leaves, leafSpineLinks=leaves * up, spines=spines,
                       spineSuperLinks=_jsnum(spines * (rx / 2)), supers=math.ceil(spines * (rx / 2) / rx))
        fab["switches"] = fab["leaves"] + fab["spines"] + fab["supers"]
        fab["transceivers"] = 2 * (fab["gpuLinks"] + fab["leafSpineLinks"] + fab["spineSuperLinks"]) if cp["optics"] else 0
        fab["kw"] = fab["switches"] * NET["switchKW"]
    net_racks = math.ceil(fab["switches"] * NET["switchU"] / max(1, I["rackU"] - 4)) if fab["switches"] > 0 else 0
    hosts = _jsnum(racks * (ch["gpus"] / 4)) if nvl else res["servers"]
    fe = dict(tors=0, spines=0, gbps=NET["frontEndGbps"].get(g.get("family")) or 200, serverLinks=0, uplinks=0, transceivers=0, kw=0)
    if cp["frontend"]:
        fe["tors"] = 2 * racks
        fe["spines"] = max(2, math.ceil(fe["tors"] * 8 / 64)) if racks > 1 else 0
        fe["serverLinks"] = hosts * NET["frontEndPortsPerServer"]
        fe["uplinks"] = fe["tors"] * 8 if fe["spines"] > 0 else 0
        fe["transceivers"] = 2 * fe["uplinks"] if cp["optics"] else 0
        fe["kw"] = fe["tors"] * NET["torKW"] + fe["spines"] * NET["switchKW"]
    mg = dict(switches=racks + net_racks if cp["mgmt"] else 0, cables=hosts * 2 if cp["mgmt"] else 0)
    network_kw = fab["kw"] + fe["kw"] + mg["switches"] * NET["mgmtKW"]
    total_racks = racks + net_racks
    full_racks = racks if nvl else math.floor(res["servers"] / per_rack)
    last_rack = 0 if nvl else res["servers"] - full_racks * per_rack
    blank_u = (full_racks * max(0, rack_u - reserved_u - per_rack * server_u)
               + (max(0, rack_u - reserved_u - last_rack * server_u) if last_rack > 0 else 0)) if (not nvl and cp["blanking"]) else 0
    parts = []

    def add(cat, item, qty, note=""):
        if qty > 0:
            parts.append({"cat": cat, "item": item, "qty": _jsnum(qty), "note": note})

    add("Compute", f"{g['name']} rack (72 GPUs)" if nvl else f"{g['name']} server ({res['gps']} GPUs, {server_u}U)",
        racks if nvl else res["servers"], "Rack-scale system incl. NVLink switch trays" if nvl else f"≈{server_kw:.1f} kW each")
    if nvl:
        add("Compute", "NVLink switch trays (inside racks)", racks * NET["nvlinkTraysPerRack"], "Included in the rack")
    cool_txt = "Direct liquid cooled" if cooling == "liquid" else "Rear-door heat exchanger" if cooling == "rdhx" else "Air cooled"
    add("Racks", f"{rack_u}U compute rack", racks, f"{cool_txt} · up to {_jsnum(cap_kw)} kW")
    add("Racks", f"{I['rackU']}U network rack", net_racks, "GPU fabric switches")
    if fabric_needed:
        tech = "Ethernet (RoCE)" if I.get("fabricType") == "eth" else "InfiniBand"
        sw_t = NET["switchTbpsFast"] if link >= 1600 else NET["switchTbps"]
        add("GPU fabric", f"GPU network card {_jsnum(link)}G ({tech})", fab["gpuLinks"], "One per GPU")
        add("GPU fabric", f"Leaf switch {_jsnum(sw_t)} Tb/s", fab["leaves"],
            f"{fab['down']} down / {fab['up']} up × {_jsnum(link)}G" if fab["tiers"] > 1 else "Single switch")
        add("GPU fabric", f"Spine switch {_jsnum(sw_t)} Tb/s", fab["spines"], "")
        add("GPU fabric", f"Super-spine switch {_jsnum(sw_t)} Tb/s", fab["supers"], "Three-tier fabric")
        add("GPU fabric", f"Fibre links (GPU–leaf, leaf–spine{', spine–super-spine' if fab['supers'] else ''})",
            fab["gpuLinks"] + fab["leafSpineLinks"] + fab["spineSuperLinks"], f"{_jsnum(I['oversub'])}:1 oversubscription")
        add("GPU fabric", "Optical transceivers", fab["transceivers"], "Two per fibre link")
    if cp["frontend"]:
        add("Front-end network", f"Top-of-rack switch ({_jsnum(fe['gbps'])}G)", fe["tors"], "Two per rack")
        add("Front-end network", "Front-end spine switch", fe["spines"], "")
        add("Front-end network", f"Server links {_jsnum(fe['gbps'])}G (copper, in rack)", fe["serverLinks"], f"{NET['frontEndPortsPerServer']} per server")
        add("Front-end network", "Optical transceivers (uplinks)", fe["transceivers"], "")
    if cp["mgmt"]:
        add("Management", "1G management switch", mg["switches"], "One per rack")
        add("Management", "Management cables (Cat6)", mg["cables"], "BMC + host")
    if cp["optics"]:
        add("Cabling", "Patch panel (1U)", total_racks, "One per rack")
    if cp["pdu"]:
        add("Power", "Rack PDU (A/B feeds)", total_racks * 2, "Two per rack")
    if cp["blanking"]:
        add("Racks", "Blanking panels (U)", blank_u, "Fill empty slots for airflow")
    res["itKW"] = compute_kw + network_kw
    res["facKW"] = res["itKW"] * C["pue"]
    res["infra"] = dict(rackU=rack_u, serverU=server_u, serverKW=server_kw, serverKg=server_kg, perRack=per_rack, racks=racks,
                        netRacks=net_racks, totalRacks=total_racks, fullRacks=full_racks, lastRackServers=last_rack,
                        rackKW=rack_kw, rackKg=rack_kg, limitBy=limit_by, cooling=cooling, capKW=cap_kw, reservedU=reserved_u,
                        rows=math.ceil(total_racks / (I.get("racksPerRow") or FAC["racksPerRow"])),
                        floorM2=total_racks * FAC["rackFootprintM2"] * FAC["aisleFactor"], computeKW=compute_kw,
                        networkKW=network_kw, liquidKW=res["itKW"] if cooling == "liquid" else 0, fabric=fab, frontEnd=fe,
                        mgmt=mg, parts=parts, warnings=warnings, nvl=nvl, comps=cp, settings=I)


def cost_estimate(res: dict, inp: dict, data: dict = None) -> dict | None:
    """ROUGH indicative cost ranges (see COST_CAVEAT). Mirrors ``costEst()`` in js/engine.js."""
    if res.get("infeasible"):
        return None
    d = data or DATA
    C, g, ci = d["constants"], res["gpu"], inp.get("cost") or {}
    if ci.get("gpu") == g["id"] and (ci.get("plo") or 0) > 0 and (ci.get("phi") or 0) > 0:
        plo, phi = ci["plo"], ci["phi"]
    else:
        plo, phi = g["price"]
    base = d["serverBaseCostPer8"].get(g["form"], d["serverBaseCostPer8"]["SXM"])
    slots = res["servers"] * (res["gps"] or 1)
    years = ci.get("years") or 3
    kwh = 0.12 if ci.get("kwh") is None else ci["kwh"]
    util = (ci.get("util") or 50) / 100
    maint = (10 if ci.get("maint") is None else ci["maint"]) / 100
    hw_lo = res["gpus"] * plo + slots / 8 * base[0]
    hw_hi = res["gpus"] * phi + slots / 8 * base[1]
    cap_lo, cap_hi = hw_lo * (1 + C["netLo"]), hw_hi * (1 + C["netHi"])
    hours = 8760 * years
    en_lo, en_hi = res["facKW"] * C["drawLo"] * hours * kwh, res["facKW"] * C["drawHi"] * hours * kwh
    m_lo, m_hi = cap_lo * maint * 0.8 * years, cap_hi * maint * 1.2 * years
    tco_lo, tco_hi = cap_lo + en_lo + m_lo, cap_hi + en_hi + m_hi
    tokens = res["aggTps"] * util * hours * 3600
    return dict(plo=plo, phi=phi, gpuLo=res["gpus"] * plo, gpuHi=res["gpus"] * phi, capLo=cap_lo, capHi=cap_hi,
                enLo=en_lo, enHi=en_hi, mLo=m_lo, mHi=m_hi, tcoLo=tco_lo, tcoHi=tco_hi, mid=(tco_lo + tco_hi) / 2,
                perMLo=tco_lo / tokens * 1e6 if tokens > 0 else NAN,
                perMHi=tco_hi / tokens * 1e6 if tokens > 0 else NAN, years=years, kwh=kwh, util=util, maint=maint)


def compute_all(inp: dict, data: dict = None) -> dict:
    """Estimate the workload on every GPU, rank them and pick the recommendation (``computeAll()``)."""
    d = data or DATA
    m = model_from(inp, data)
    rows = []
    for g in d["gpus"]:
        r = estimate(m, g, inp, data)
        r["cost"] = cost_estimate(r, inp, data)
        rows.append(r)
    cmid = lambda r: r["cost"]["mid"] if r["cost"] else INF
    keys = {
        "servers": lambda r: (r["infeasible"], not r["fitsServer"], r["servers"], r["facKW"], r["gpus"]),
        "power": lambda r: (r["infeasible"], r["facKW"], r["servers"]),
        "cost": lambda r: (r["infeasible"], cmid(r), r["facKW"]),
        "gpus": lambda r: (r["infeasible"], r["gpus"], r["facKW"]),
    }
    ranked = sorted(rows, key=keys[inp.get("rankBy") or "servers"])
    sel = next(r for r in rows if r["gpu"]["id"] == inp["gpu"])
    return dict(inp=inp, model=m, all=rows, ranked=ranked, best=ranked[0], sel=sel, calibration=calibration_factors(data))


# --------------------------------------------------------------------------- analysis helpers
def sweep(inp: dict, param: str, values: Iterable, gpus: Iterable[str] | None = None, data: dict = None):
    """Vary one input (e.g. ``users`` or ``ttft``) and estimate each GPU. Returns a pandas DataFrame."""
    import pandas as pd
    d = data or DATA
    out = []
    gids = list(gpus) if gpus else [g["id"] for g in d["gpus"]]
    for v in values:
        i = deepcopy(inp)
        i[param] = v
        m = model_from(i, data)
        for gid in gids:
            r = estimate(m, _gpu(gid, data), i, data)
            bad = r["infeasible"]
            out.append({param: v, "gpu": r["gpu"]["name"], "gpus": None if bad else r["gpus"],
                        "servers": None if bad else r["servers"], "racks": None if bad else r["infra"]["totalRacks"],
                        "facility_kW": None if bad else r["facKW"],
                        "ttft_ms": None if bad else round(r["ttft"] * 1000), "limited_by": r["limit"]})
    return pd.DataFrame(out)


def plan(scenarios: list[dict], data: dict = None) -> dict:
    """Multi-workload plan: each scenario ({'name', 'inp'}) estimated on its own selected GPU, plus totals."""
    import pandas as pd
    d = data or DATA
    res = [(s["name"], compute_all(s["inp"], data)) for s in scenarios]
    rows = []
    for name, R in res:
        r = R["sel"]
        bad = r["infeasible"]
        rows.append({"workload": name, "model": R["model"]["name"], "precision": R["inp"]["prec"], "users": R["inp"]["users"],
                     "gpu": r["gpu"]["name"], "gpus": None if bad else r["gpus"], "servers": None if bad else r["servers"],
                     "racks": None if bad else r["infra"]["totalRacks"],
                     "gpu_memory_GB": None if bad else r["totalGpuMemRaw"],
                     "host_RAM_total_GB": None if bad else r["hostTotalRecGB"],
                     "facility_kW": None if bad else round(r["facKW"], 2),
                     "hw_cost_low_$": round(r["cost"]["capLo"]) if r["cost"] else None,
                     "hw_cost_high_$": round(r["cost"]["capHi"]) if r["cost"] else None,
                     "limited_by": r["limit"]})
    df = pd.DataFrame(rows)
    alt = []
    for g in d["gpus"]:
        tot = dict(gpu=g["name"], gpus=0, servers=0, racks=0, facility_kW=0.0, feasible=True)
        for _, R in res:
            r = next(a for a in R["all"] if a["gpu"]["id"] == g["id"])
            if r["infeasible"]:
                tot["feasible"] = False
            else:
                tot["gpus"] += r["gpus"]; tot["servers"] += r["servers"]
                tot["racks"] += r["infra"]["totalRacks"]; tot["facility_kW"] += r["facKW"]
        alt.append(tot)
    alt_df = pd.DataFrame(alt).sort_values(["feasible", "servers", "facility_kW"], ascending=[False, True, True]).reset_index(drop=True)
    return dict(workloads=df, totals=df[["gpus", "servers", "racks", "gpu_memory_GB", "host_RAM_total_GB", "facility_kW",
                                         "hw_cost_low_$", "hw_cost_high_$"]].sum(numeric_only=True),
                single_gpu_options=alt_df, results=res)


def comparison_table(result: dict):
    """All GPUs for one result, ranked, as a pandas DataFrame (same columns as the web app's CSV)."""
    import pandas as pd
    out = []
    for i, r in enumerate(result["ranked"], 1):
        c, bad = r["cost"], r["infeasible"]
        out.append({"rank": i, "gpu": r["gpu"]["name"], "vendor": r["gpu"]["vendor"], "form": r["gpu"]["form"],
                    "memory_GB": r["gpu"].get("memRaw") or r["gpu"]["mem"], "calibration": round(r["calFactor"], 2),
                    "gpus_per_copy": None if bad else r["rep"], "total_gpus": None if bad else r["gpus"],
                    "spare_gpus": r.get("spareGpus", 0), "servers": None if bad else r["servers"],
                    "racks": None if bad else r["infra"]["totalRacks"],
                    "total_gpu_mem_GB": None if bad else r["totalGpuMemRaw"],
                    "total_TFLOPS": None if bad else round(r["totalTflops"]),
                    "host_RAM_per_server_GB": None if bad else r["hostRecGB"],
                    "facility_kW": None if bad else round(r["facKW"], 2),
                    "tok_s_per_user": None if bad else round(r["perUserTps"], 1),
                    "ttft_ms": None if bad else round(r["ttft"] * 1000),
                    "hw_cost_low_$": round(c["capLo"]) if c else None, "hw_cost_high_$": round(c["capHi"]) if c else None,
                    "tco_low_$": round(c["tcoLo"]) if c else None, "tco_high_$": round(c["tcoHi"]) if c else None,
                    "limited_by": r["limit"]})
    return pd.DataFrame(out)


def parts_table(res: dict):
    """Infrastructure parts list (racks, network, cabling, power) for one estimate, as a DataFrame."""
    import pandas as pd
    if res.get("infeasible") or not res.get("infra"):
        return pd.DataFrame(columns=["category", "item", "qty", "note"])
    return pd.DataFrame([{"category": p["cat"], "item": p["item"], "qty": p["qty"], "note": p["note"]} for p in res["infra"]["parts"]])


def calibration_table(data: dict = None):
    """Modelled (theoretical) vs measured benchmark throughput and the resulting per-GPU factors."""
    import pandas as pd
    cal = calibration_factors(data)
    return pd.DataFrame([{"benchmark": r["id"], "model": r["model"], "gpu": r["gpu"], "precision": r["prec"],
                          "measured_tok_s_per_gpu": round(r["measured"]), "modelled_tok_s_per_gpu": round(r["modelled"]),
                          "ratio": round(r["ratio"], 2), "source": r["source"], "date": r["date"]} for r in cal["rows"]])


def models_table(data: dict = None):
    import pandas as pd
    return pd.DataFrame([{k: m.get(k) for k in ("id", "name", "total", "active", "kv", "state", "open", "est", "src", "checked")}
                         for m in (data or DATA)["models"]])


def gpus_table(data: dict = None):
    import pandas as pd
    cal = calibration_factors(data)["factors"]
    return pd.DataFrame([{**{k: g.get(k) for k in ("id", "name", "vendor", "family", "form", "mem", "memRaw", "bw", "fp16",
                                                     "fp8", "fp4", "fp32", "tdp", "price", "checked")},
                          "chassis": f"{g['chassis']['u']}U · {g['chassis']['gpus']} GPUs · {g['chassis']['kw']} kW · {g['chassis']['cooling']}",
                          "calibration": round(cal[g["id"]]["factor"], 2), "cal_basis": cal[g["id"]]["basis"]}
                         for g in (data or DATA)["gpus"]])


if __name__ == "__main__":  # tiny CLI: python pangolin_planner.py llama31-8b h100 500
    import sys
    a = sys.argv[1:]
    inp = default_inputs(**({"model": a[0]} if a else {}), **({"gpu": a[1]} if len(a) > 1 else {}),
                         **({"users": int(a[2])} if len(a) > 2 else {}))
    R = compute_all(inp)
    s, b = R["sel"], R["best"]
    print(f"Pangolin GPU Planner {__version__} – {R['model']['name']}, {inp['users']} users, {inp['prec']}")
    if s["infeasible"]:
        print(f"Selected {s['gpu']['name']}: not feasible – {s['limit']}")
    else:
        I = s["infra"]
        print(f"Selected {s['gpu']['name']}: {s['gpus']} GPUs, {s['servers']} servers, {I['totalRacks']} racks, "
              f"{s['facKW']:.1f} kW, limited by {s['limit']}")
    print(f"Recommended: {b['gpu']['name']} x {b['gpus']}")
