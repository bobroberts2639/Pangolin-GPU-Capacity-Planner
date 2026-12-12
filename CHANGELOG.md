# Changelog

All notable changes to this project are documented here. Format: [Keep a Changelog](https://keepachangelog.com/), versioning: [SemVer](https://semver.org/).

## [Unreleased]
### Roadmap
- Added v3.2 Nautobot integration.
- Added v3.3 NetBox integration.
- Added v3.4 build tier selector (light budget view) and a subtle colour refresh.
- Added "Going forward: redundancy and resiliency" as a standing principle with items to evaluate.

## [3.0.1] – 2026-12-03
### Data (monthly review, December 2026)
- **New models:** Muse Spark Open (Meta, 816B / 42B active, KV 248 KiB/token), Inkling 2 Small (Thinking Machines, 594B / 17B active, KV 32 KiB/token + ≈168 MB sliding-window cache per user), Amazon Ergo (1.1T / 55B active; KV size is a placeholder estimate until the attention layout is checked).
- **New GPUs:** NVIDIA Rubin HGX NVL8 (preliminary, 2U liquid-cooled 8-GPU node) and AMD Instinct MI350P (PCIe, 144 GB HBM3E, 600 W).
- **Spec correction:** Rubin (VR NVL72) power per GPU 1.8 kW → 2.3 kW (vendor HGX Rubin guides); still preliminary.
- **Benchmarks:** 3 MLPerf Inference v6.1 Llama-2-70B offline results (GB300 NVL72, MI355X, MI350P).
- `checked` dates refreshed for entries re-confirmed this month.
### Changed
- **Reference test values changed** because of the new GB300 benchmark: the GB300 calibration factor rose from 0.488 to 0.539, and Rubin and B300 borrow the GB300 factor. Rubin therefore needs fewer GPUs in three reference cases (qwen_mi355x_p20: best 6 → 5 GPUs, selected 12 → 11; deepseek_rubin_2n: 24 → 16 GPUs, 84.0 → 56.6 kW; l405b_h100_ttft: best 80 → 72 GPUs). Model/GPU counts in the data test updated (32 models, 24 GPUs, ≥ 11 benchmarks).

## [3.0.0] – 2026-12-01
### Added
- **Benchmark calibration:** throughput is calibrated per GPU against 8 published MLPerf Inference results (measured ÷ modelled, clamped 0.35–1.5; same-family reference or median for GPUs without results). Reports show the data, ratios and sources. "Theoretical" option to switch it off.
- **Latency targets:** time-to-first-token target (200 ms – 5 s). The planner adds capacity until it is met under load, or marks the GPU as unable to meet it. The speed target now also shows ms per token.
- **Facility planning:** racks (rack units and power limit by cooling type: air 25, rear-door 50, liquid 140 kW), kW per rack, weight, rows, floor area, cooling warnings. Server size, power and weight come from a new per-GPU chassis catalogue.
- **Network:** rail-optimised leaf/spine GPU fabric (auto when a model copy spans servers; 2- or 3-tier), front-end and management networks, cables and optics.
- **Infrastructure details** section (collapsed by default): rack height, cooling, power limit, racks per row, fabric on/off/auto, oversubscription, link speed, InfiniBand/Ethernet, and component tick boxes.
- **Drawings:** rack elevation and network diagram in every report, with "planning drawing – not for construction" title blocks, SVG download and print/PDF. (The network diagram, planned for v3.1, ships in v3.0.)
- **Parts list** in the report, Excel (new *Infrastructure* sheet) and Python (`parts_table`). New *Calibration* Excel sheet.
- **Custom models & GPUs** editor (per browser, JSON export/import, included in scenario exports), tagged "user-supplied" throughout.
- **Glossary:** 41 plain-English explanations behind ⓘ icons, with an *Explain terms* switch; `docs/GLOSSARY.md` generated from the same file.
- **Data management:** `src` and `checked` on every model and GPU; `scripts/data_tool.py` (validate, stale, CSV export/import, format, glossary-md); validation in CI; monthly `data-check.yml` workflow. Data updates arrive as reviewed pull requests.
- **4 models:** Llama-2-70B (MLPerf reference), Llama-3.1-70B, Llama-3.1-405B, DeepSeek-R1.
- **JS/Python parity test** (60 random scenarios × all GPUs, incl. racks and parts).
- Racks in the GPU comparison, scenario comparison, plans and copied summary.
### Changed
- **Results change from v2.** Power now uses typical server systems (e.g. DGX H100 10.2 kW) plus network equipment instead of GPU TDP + 30%; prompt processing (prefill) now counts towards the compute load; calibration is on by default. Expect different GPU counts for compute-heavy workloads and different power figures. Reference test values were updated.
- Engine moved from `js/app.js` to `js/engine.js` (no UI; usable from Node). `constants.hostOverhead` removed.
- Header subtitle now reads "AI Inference Capacity & Cost Estimator" (one old wording was missed in 2.1.0).

## [2.1.0] – 2026-12-01
### Changed
- **Renamed:** Pangolin GPU Planner – AI Inference Capacity & Cost **Estimator**. Wording throughout the app, docs, notebook and code now uses estimate/estimator/estimation.
- **API (breaking):** engine function `size()` renamed to `estimate()` in `js/app.js` and `python/pangolin_planner.py`.
- **Concurrent users:** range extended from 100,000 to **10,000,000** (new options: 250K, 500K, 1M, 2.5M, 5M, 10M).
### Added
- Report warning for very large deployments (over 50 MW facility power).

## [2.0.0] – 2026-11-22
### Added
- **Name:** Pangolin GPU Planner.
- **PWA:** web app manifest, offline service worker, app icons and an Install button.
- **Shared data:** `js/data.js` holds all models, GPUs and assumptions for both the web app and Python.
- **Python and notebook:** Python engine (`python/pangolin_planner.py`), verified identical to the web app (60 random scenarios × 22 GPUs), plus a Jupyter notebook with sweeps, plans, cost sensitivity and Excel export.
- **Precision:** FP4 (native on Blackwell, GB200/GB300, Rubin, MI355X; weight-only 4-bit elsewhere).
- **9 GPUs:** H100 PCIe, H100 NVL, H200 NVL, GB200 NVL72, GB300 NVL72, Rubin (preliminary), MI300X, MI325X, MI355X.
- **Redundancy:** None, N+1, N+2, +10%, +20%, 2N.
- **Load and ranking:** peak load factor (1–3×), and ranking by servers, power, rough cost or GPU count.
- **Rough cost estimate:** CapEx, energy, maintenance, TCO and cost per 1M tokens, with a prominent caveat emptor notice.
- **Scenarios:** save, load, update, delete, import/export (.json), side-by-side comparison, and multi-workload plans with a parts list by GPU type and the best single GPU type for the plan.
- **Exports:** Excel (.xlsx, dependency-free), CSV and print/PDF with branding.
- **Hardware spec:** total GPU memory, TFLOPS by precision, host RAM (minimum/recommended), CPU cores, NVMe, power.
- **Project files:** regression tests, GitHub Actions (Pages deploy and tests), QR codes, README.
### Changed
- GPUs per server capped by form factor (8 PCIe/SXM/OAM, 72 NVL72).
- The GPUs-per-copy search tries larger tensor-parallel groups and keeps the cheapest total.
### Fixed
- Qwen 3.8-27B KV cache (64 KiB/token, plus DeltaNet state); Kimi K3.1 recurrent state; B300 usable memory (268 GB).
- Infeasible speed targets are now reported instead of running away to millions of GPUs.

## [1.0.0] – 2026-11-21
### Added
- First browser-based planner built from the planner spreadsheet: 7 dropdown inputs, Generate report, comparison of 13 GPUs.
