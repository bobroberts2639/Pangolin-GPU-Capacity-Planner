# Roadmap – Pangolin GPU Planner

Current release: **v2.1.0** (2026-12-01), live at https://bobroberts2639.github.io/Pangolin-GPU-Capacity-Planner/

## v3 – planned (target: early December 2026)

### Design principles for v3
- **Primary audience: software developers and AI researchers**, not only network architects and data-centre engineers. The main view answers "how many GPUs and servers, what does it cost, how fast" in plain language.
- **Keep the main planner simple.** New infrastructure detail (network parts, rack drawings) lives in a **separate, optional section** that is collapsed by default, so the core flow stays: choose a model, describe the workload, generate a report.
- **Visual first:** each diagram comes with a one-line plain-English summary (e.g. "4 racks, 8 servers, 2 network tiers").
- Every drawing carries a "planning drawing, not for construction" title block, with the same caveat approach as costs.
- **Plain-English explanations:** an optional "explain this" control (small ⓘ icon or tooltip) next to technical terms such as rail-optimised, leaf/spine, 1:1 non-blocking, NVLink domain, oversubscription, tensor parallel, KV cache and PUE. Each gives a one- or two-sentence plain-language explanation, so readers without a network or data-centre background can follow the reports and diagrams. Explanations live in one glossary file shared by the app and the docs, and can be switched off.

### 1. Benchmark calibration
- Calibrate the engine's efficiency factors (now fixed: 70% HBM bandwidth, 40% decode compute, 50% prefill) against published results (MLPerf Inference, vLLM / SGLang / TensorRT-LLM benchmarks), per GPU and, where possible, per model.
- Show "modelled vs. measured" with the source and date for each benchmark.
- Keep the Python engine (`python/pangolin_planner.py`) and the web app in step; update `tests/test_engine.py`.

### 2. Facility planning
- Racks needed, kW per rack, rack power density checks (air vs. liquid cooling thresholds).
- Cooling type per GPU (air / direct liquid cooling); NVL72 rack-scale handling (~120–140 kW per rack).
- Network fabric estimates move to the new **Infrastructure details** section (see 7).
- Floor space and power/cooling summary for the facility team.

### 3. Latency targets
- Inputs for maximum time to first token (TTFT) and per-token latency, alongside throughput.
- Plan for whichever is stricter. Flag when a target cannot be met on a GPU.

### 4. Data management
- Keep model/GPU data in a maintainable source (the user's spreadsheet or CSV/JSON with a `source` and `last_checked` column for every figure).
- Validation script plus CI check. Show a "data last reviewed" date in reports.

### 5. Custom models and GPUs in the app
- Add/edit models and GPUs from the UI (stored per browser, export/import as JSON), clearly marked as user-supplied in reports.

### 6. Monthly data update
- Scheduled task (monthly) that checks for new GPUs, model releases and price changes, updates `js/data.js`, and opens a **pull request for review**. Nothing merges automatically.

### 7. Infrastructure details section (new, optional)
A separate area of the planner, collapsed by default, so the main planner stays simple.
- **Component checkboxes:** choose what to include in the plan and parts list: GPU fabric (scale-out), front-end/storage network, management network, optics and cables, PDUs, blanking panels. Sensible defaults are pre-ticked. Unticked items drop out of drawings, totals and exports.
- **Network parts list:** leaf and spine switches, GPU network cards, optics, and cables by type (copper in-rack, optical between racks), with port counts.
- **Simple options with defaults:** oversubscription (1:1 / 2:1 / 3:1), link speed per GPU (400G / 800G, defaulted from the GPU type), InfiniBand or Ethernet.
- Keeps the advanced settings out of the main input form.

### 8. Visual diagrams
- **v3.0 – Rack elevation:** front (and optional rear) view per rack, showing servers, switches, patch panels and blanking at their rack-unit positions, plus a rack summary (GPUs, kW, weight, rack units used) and a "planning drawing" title block. Generated from the plan, using a new server-chassis catalogue (rack units, kW, weight, cooling) and rack standards (42/48/52U, power cap per rack by cooling type).
- **v3.1 – Network diagram:** rail-optimised leaf/spine view of the GPU fabric (spines → rail leaves → racks), with NVLink domains shown per server or per NVL72 rack, and a short summary of port counts. Switches to a multi-pod layout automatically for large clusters. Front-end and management networks as separate, optional diagrams.
- **Exports:** SVG and PDF from the start; draw.io (editable, converts to Visio) and NetBox CSV for DCIM handoff as follow-ups.
- Diagrams are drawn by the app itself (no external libraries), so it stays offline-capable and installable.

## Later (tabled)
- **Data-centre-friendly schematics:** block-level power and cooling one-line diagrams and row/pod floor layouts for facility and engineering teams.
- DXF (AutoCAD) export.

## Ideas parking lot
- Training / fine-tuning estimates (currently inference only).
- Prefix caching, speculative decoding, disaggregated prefill/decode in the model.
- Cloud rental vs. own-hardware comparison (with the same caveat emptor rules as costs).
