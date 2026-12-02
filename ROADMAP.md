# Roadmap – Pangolin GPU Planner

Current release: **v3.0.0** (2026-12-01), live at https://bobroberts2639.github.io/Pangolin-GPU-Capacity-Planner/

## v3.0 – released 2026-12-01 ✅

Design principles followed: the main planner stays simple for software developers and AI researchers; infrastructure detail lives in an optional collapsed section; diagrams come with a one-line summary and a "planning drawing – not for construction" title block; technical terms have plain-English ⓘ explanations from one shared glossary.

| # | Item | Status |
|---|---|---|
| 1 | Benchmark calibration: per-GPU factors from MLPerf Inference, modelled vs. measured with sources in every report | ✅ Done (8 results; per-model factors still to come) |
| 2 | Facility planning: racks, kW per rack, cooling checks, NVL72 rack-scale, floor area | ✅ Done |
| 3 | Latency targets: time to first token and per-token latency, flag when not achievable | ✅ Done |
| 4 | Data management: `src` / `checked` on every entry, validation script, CI | ✅ Done (CSV round-trip via `scripts/data_tool.py`) |
| 5 | Custom models and GPUs in the app | ✅ Done |
| 6 | Monthly data update: scheduled task opens a pull request for review; never merges automatically | ✅ Done (plus monthly `data-check.yml`) |
| 7 | Infrastructure details section (collapsed), component tick boxes, network parts list | ✅ Done |
| 8 | Rack elevation (v3.0) and network diagram (planned v3.1) with SVG/PDF export | ✅ Both shipped in v3.0 |

## v3.1 – next
- **Network diagram extras:** front-end and management networks as separate optional diagrams; explicit multi-pod layout for very large clusters (today: tiers with "+N more").
- **Rack elevation:** rear view (PDUs, cabling) and the network rack.
- **Exports:** draw.io (editable, converts to Visio) and NetBox CSV for DCIM handoff.
- **Calibration:** more benchmarks (Hopper H100, Ampere, MI325X, Rubin when published) and per-model factors where results allow; open serving-engine benchmarks (vLLM, SGLang).

## Later (tabled)
- **Data-centre-friendly schematics:** block-level power and cooling one-line diagrams and row/pod floor layouts for facility and engineering teams.
- DXF (AutoCAD) export.

## Ideas parking lot
- Training / fine-tuning estimates (currently inference only).
- Prefix caching, speculative decoding, disaggregated prefill/decode in the model.
- Cloud rental vs. own-hardware comparison (with the same caveat emptor rules as costs).
