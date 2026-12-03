"""Regression tests for the Python estimation engine (mirrors js/engine.js; see test_parity.py).

Reference values come from the web app and the Python port, which are checked to agree on randomised
scenarios across all GPUs. If you change the engine or js/data.js on purpose, update these values and
note the change in CHANGELOG.md.
"""
import json
import math
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "python"))
sys.path.insert(0, str(ROOT / "scripts"))
import pangolin_planner as pp  # noqa: E402
import data_tool  # noqa: E402

CASES = {
    # name: (inputs, best_gpu_id, best_gpus, selected_gpus, selected_servers, selected_kW, limit, racks)
    "llama_h100_default": ({}, "a30", 2, 1, 1, 5.005, "Model weights (minimum footprint)", 1),
    "kimi_fp4_b300_n1": (dict(model="kimi-k31", prec="FP4", users=1000, gpu="b300", gps=8, tps=20, redund="n1", peak=1.5),
                         "mi355x", 16, 24, 3, 58.24, "Memory capacity", 1),
    "qwen_mi355x_p20": (dict(model="qwen38-27b", prec="FP8", users=5000, gpu="mi355x", gps=8, tps=30, redund="p20"),
                        "rubin", 5, 11, 2, 38.09, "Compute (TFLOPS)", 1),
    "deepseek_rubin_2n": (dict(model="deepseek-v41", prec="FP8", users=10000, gpu="rubin", gps=72, tps=50, redund="2n"),
                          "rubin", 16, 16, 1, 56.579, "Compute (TFLOPS)", 1),
    "llama_l4_fast": (dict(model="llama31-8b", users=100, gpu="l4", gps=2, tps=100),
                      "h100nvl", 2, 32, 16, 12.48, "Memory bandwidth (token speed)", 2),
    "l405b_h100_ttft": (dict(model="llama31-405b", prec="FP16", users=2500, gpu="h100", gps=8, tps=30, ttft=1000, redund="n1", util=90),
                        "rubin", 72, 256, 32, 474.89, "Compute (TFLOPS)", 17),
}


@pytest.mark.parametrize("name", CASES)
def test_reference_cases(name):
    inp, best_id, best_gpus, gpus, servers, kw, limit, racks = CASES[name]
    R = pp.compute_all(pp.default_inputs(**inp))
    assert R["best"]["gpu"]["id"] == best_id
    assert R["best"]["gpus"] == best_gpus
    s = R["sel"]
    assert (s["gpus"], s["servers"]) == (gpus, servers)
    assert s["facKW"] == pytest.approx(kw, abs=1e-3)
    assert s["limit"] == limit
    assert s["infra"]["totalRacks"] == racks


def test_data_file_is_valid():
    assert data_tool.validate(pp.DATA) == []
    assert len(pp.DATA["models"]) == 32 and len(pp.DATA["gpus"]) == 24 and len(pp.DATA["benchmarks"]) >= 11


def test_glossary_terms_used_in_app_exist():
    gl = data_tool.load_glossary()
    used = set()
    for f in ("index.html", "js/app.js"):
        text = (ROOT / f).read_text(encoding="utf-8")
        import re
        used |= set(re.findall(r'data-gl="([a-z0-9-]+)"', text)) | set(re.findall(r'gl\("([a-z0-9-]+)"\)', text))
    missing = used - set(gl)
    assert not missing, f"glossary terms used but not defined: {missing}"


def test_infeasible_speed_target():
    # A 70B dense model on L4 tops out near 96 tok/s per user even with a 64-GPU copy
    inp = pp.default_inputs(model="llama2-13b", ov={"total": 70, "active": 70}, gpu="l4", tps=100, gps=8)
    r = pp.compute_all(inp)["sel"]
    assert r["infeasible"] and math.isinf(r["gpus"])


def test_infeasible_ttft_target():
    r = pp.compute_all(pp.default_inputs(model="llama31-405b", prec="FP16", gpu="l4", isl=8192, ttft=200, tps=0, gps=8))["sel"]
    assert r["infeasible"] and "time to first token" in r["limit"]


def test_ttft_target_adds_capacity_and_is_met():
    base = dict(model="llama31-70b", prec="FP8", users=2000, gpu="h200", gps=8, tps=20, isl=4096, osl=512)
    free = pp.compute_all(pp.default_inputs(**base))["sel"]
    tight = pp.compute_all(pp.default_inputs(**base, ttft=500))["sel"]
    assert tight["gpus"] >= free["gpus"]
    assert tight["ttft"] <= 0.5 + 1e-9


def test_more_users_never_needs_fewer_gpus():
    prev = 0
    for u in (10, 100, 1000, 10000):
        g = pp.compute_all(pp.default_inputs(model="glm53", prec="FP8", users=u, gpu="b200", gps=8))["sel"]["gpus"]
        assert g >= prev
        prev = g


def test_ten_million_users_scales():
    small = pp.compute_all(pp.default_inputs(model="llama31-8b", prec="FP8", gpu="b300", gps=8, tps=30, users=1_000_000))["sel"]
    big = pp.compute_all(pp.default_inputs(model="llama31-8b", prec="FP8", gpu="b300", gps=8, tps=30, users=10_000_000))["sel"]
    assert not big["infeasible"]
    assert 9 * small["gpus"] <= big["gpus"] <= 11 * small["gpus"]


def test_redundancy_adds_spares():
    base = pp.compute_all(pp.default_inputs(gps=8, users=1000))["sel"]
    n1 = pp.compute_all(pp.default_inputs(gps=8, users=1000, redund="n1"))["sel"]
    two_n = pp.compute_all(pp.default_inputs(gps=8, users=1000, redund="2n"))["sel"]
    assert n1["gpus"] > base["gpus"] and two_n["gpus"] == 2 * base["gpus"]


def test_calibration_factors():
    cal = pp.calibration_factors()
    f = cal["factors"]
    lo, hi = pp.DATA["calibration"]["clamp"]
    assert all(lo <= v["factor"] <= hi for v in f.values())
    assert f["h200"]["basis"] == "measured" and f["h100"]["basis"] == "family" and f["h100"]["factor"] == f["h200"]["factor"]
    assert f["a100"]["basis"] == "default" and f["a100"]["factor"] == pytest.approx(cal["median"])
    # turning calibration off uses datasheet efficiency
    on = pp.compute_all(pp.default_inputs(model="llama31-70b", prec="FP8", gpu="mi300x", users=5000, gps=8))["sel"]
    off = pp.compute_all(pp.default_inputs(model="llama31-70b", prec="FP8", gpu="mi300x", users=5000, gps=8, calib=False))["sel"]
    assert off["calFactor"] == 1 and on["gpus"] >= off["gpus"]


def test_fabric_auto_only_when_copy_spans_servers():
    fits = pp.compute_all(pp.default_inputs(model="llama31-8b", gpu="h100", gps=8, users=1000))["sel"]
    spans = pp.compute_all(pp.default_inputs(model="llama31-405b", prec="FP16", gpu="h100", gps=8, users=1000))["sel"]
    assert not fits["infra"]["fabric"]["needed"] and spans["infra"]["fabric"]["needed"]
    forced = pp.compute_all(pp.default_inputs(model="llama31-8b", gpu="h100", gps=8, users=1000, infra={"fabric": "always"}))["sel"]
    assert forced["infra"]["fabric"]["needed"] and forced["infra"]["fabric"]["gpuLinks"] == forced["gpus"]


def test_rack_power_limit_and_cooling_warning():
    air = pp.compute_all(pp.default_inputs(model="llama31-70b", prec="FP8", gpu="b300", gps=8, users=2000, infra={"cooling": "air"}))["sel"]
    assert any("liquid" in w for w in air["infra"]["warnings"])
    liquid = pp.compute_all(pp.default_inputs(model="llama31-70b", prec="FP8", gpu="b300", gps=8, users=2000))["sel"]
    assert liquid["infra"]["cooling"] == "liquid" and liquid["infra"]["racks"] <= air["infra"]["racks"]


def test_components_can_be_excluded():
    inp = pp.default_inputs(gps=8, users=1000, infra={"comps": {"frontend": False, "mgmt": False, "pdu": False}})
    items = " ".join(p["item"] for p in pp.compute_all(inp)["sel"]["infra"]["parts"])
    assert "Top-of-rack" not in items and "management" not in items.lower() and "PDU" not in items


def test_custom_gpu_and_model(tmp_path):
    data = pp.load_data()
    base = next(g for g in data["gpus"] if g["id"] == "h200")
    pp.add_custom(models=[{"id": "custom-x", "name": "X", "total": 70, "active": 70, "kv": 320, "open": True}],
                  gpus=[{**base, "id": "custom-g", "name": "G", "vendor": "Custom", "mem": 300, "memRaw": 320}], data=data)
    R = pp.compute_all(pp.default_inputs(model="custom-x", gpu="custom-g", users=500), data=data)
    assert R["sel"]["gpu"]["custom"] and not R["sel"]["infeasible"]
    assert R["calibration"]["factors"]["custom-g"]["basis"] == "family"


def test_cost_is_a_range():
    c = pp.compute_all(pp.default_inputs())["sel"]["cost"]
    assert 0 < c["capLo"] < c["capHi"] and c["tcoLo"] < c["tcoHi"]


def test_scenario_roundtrip(tmp_path):
    f = tmp_path / "s.json"
    f.write_text(json.dumps({"version": 3, "scenarios": [{"name": "x", "inp": pp.default_inputs(users=500)}], "custom": {"models": [], "gpus": []}}))
    P = pp.plan(pp.load_scenarios(f))
    assert len(P["workloads"]) == 1 and P["totals"]["racks"] >= 1
