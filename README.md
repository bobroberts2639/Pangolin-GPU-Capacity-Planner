# Pangolin GPU Planner

**AI Inference Capacity & Cost Estimator**: work out how many dedicated GPUs, servers, racks, host RAM and power an LLM inference workload needs. It compares 22 GPU types, calibrates against published benchmarks, draws a rack elevation and network diagram, and gives a rough cost estimate.

[![Live app](https://img.shields.io/badge/launch-web%20app-76b900)](https://bobroberts2639.github.io/Pangolin-GPU-Capacity-Planner/)
[![Tests](https://github.com/bobroberts2639/Pangolin-GPU-Capacity-Planner/actions/workflows/tests.yml/badge.svg)](https://github.com/bobroberts2639/Pangolin-GPU-Capacity-Planner/actions/workflows/tests.yml)
[![PWA](https://img.shields.io/badge/PWA-installable-4fa3ff)](#install-as-an-app-pwa)
[![License: MIT](https://img.shields.io/badge/license-MIT-lightgrey)](LICENSE)

<p align="center">
  <img src="docs/screenshot-report.png" alt="Pangolin GPU Planner report" width="820">
</p>

> **Launch:** https://bobroberts2639.github.io/Pangolin-GPU-Capacity-Planner/
>
> <img src="docs/qr/pangolin-gpu-planner-qr.png" alt="QR code linking to the Pangolin GPU Planner web app" width="160">

---

## Contents
- [What it does](#what-it-does)
- [Quick start](#quick-start)
- [Install as an app (PWA)](#install-as-an-app-pwa)
- [Using the planner](#using-the-planner)
- [Python engine & Jupyter notebook](#python-engine--jupyter-notebook)
- [How the estimates work](#how-the-estimates-work)
- [Benchmark calibration](#benchmark-calibration)
- [Racks, network & drawings](#racks-network--drawings)
- [Data model & updating data](#data-model--updating-data)
- [Custom models & GPUs](#custom-models--gpus)
- [Glossary](#glossary)
- [Cost estimates: caveat emptor](#cost-estimates-caveat-emptor)
- [Project structure](#project-structure)
- [Deploying to GitHub Pages](#deploying-to-github-pages)
- [Development & tests](#development--tests)
- [Limitations](#limitations)
- [Roadmap & future improvements](#roadmap--future-improvements)
- [License](#license)

## What it does

Pick a **model**, **precision** and **workload** (input/output tokens, concurrent users, speed and time-to-first-token targets). The planner then:

- estimates the deployment on **every GPU** and recommends the best one (ranked by fewest servers, lowest power, lowest rough cost or fewest GPUs)
- reports **dedicated GPUs, servers, racks, total GPU memory, TFLOPS (FP16/FP8/FP4/TF32), host (CPU) RAM, CPU cores, power** and a **rough cost range**
- handles **peak load** (1–3×) and **redundancy** (N+1, N+2, +10/20%, 2N)
- meets **latency targets**: tokens/s per user and **time to first token**, adding capacity until both are met or flagging when a GPU can't reach them
- **calibrates** throughput against published **MLPerf Inference** results, with the measured vs. modelled figures and sources shown in every report
- plans **racks, power per rack, cooling, floor area and the network** (GPU fabric, front-end, management), with a **parts list**, a **rack elevation** and a **network diagram** (SVG download)
- explains technical terms in plain English: an ⓘ next to terms like *KV cache*, *tensor parallel* or *leaf/spine* (switch off with **Explain terms**)
- accepts **your own models and GPUs** (kept in your browser, clearly marked as user-supplied)
- **saves scenarios**, **compares** them side by side and builds **multi-workload deployment plans**, including the best single GPU type for the whole plan
- exports to **Excel (.xlsx)**, **CSV** and **PDF** (print), with optional company/project branding
- runs **entirely in the browser**: no server, no sign-up and no data leaves the device. It also works **offline** once installed.

**Coverage:**
- **32 models:** Llama (incl. 3.1-70B/405B and the MLPerf reference Llama-2-70B), Mistral, Qwen, Kimi, GLM, DeepSeek (incl. R1), Muse Spark Open, Inkling 2 Small, Amazon Ergo, plus estimated sizes for closed GPT, Gemini, Claude, Grok and Muse models.
- **24 GPUs:**
  - NVIDIA Ampere: A10, A30, A40, A100
  - NVIDIA Ada: L4, L40, L40S
  - NVIDIA Hopper: H100 (SXM, PCIe, NVL), H200 (SXM, NVL), H800
  - NVIDIA Blackwell: B100, B200, B300, GB200 NVL72, GB300 NVL72
  - NVIDIA Rubin: VR NVL72, HGX NVL8 (preliminary)
  - AMD: MI300X, MI325X, MI350P, MI355X

## Quick start

| Option | How |
|---|---|
| **Use it online** | Open https://bobroberts2639.github.io/Pangolin-GPU-Capacity-Planner/ or scan the QR code above. |
| **Open locally** | Download or clone the repo and double-click `index.html`. It works from `file://`; only the offline/install features need a web server. |
| **Local web server** | `python -m http.server 8000` in the repo folder, then open http://localhost:8000 |
| **Python / notebook** | `pip install -r requirements.txt`, then `jupyter notebook notebooks/pangolin_gpu_planner.ipynb` |

## Install as an app (PWA)

The planner is a Progressive Web App: it can be installed like a desktop or mobile app and works offline. Installing needs HTTPS, which the GitHub Pages site provides.

- **Chrome / Edge (Windows, macOS, Linux, ChromeOS):** click **Install app** in the planner's header, or use the install icon in the address bar.
- **Android (Chrome):** menu ⋮ → **Install app** / **Add to Home screen**.
- **iPhone / iPad (Safari):** Share → **Add to Home Screen**.

Updates install automatically the next time the app is opened online. Saved scenarios are kept in the browser's local storage on each device. Use **Export scenarios (.json)** to back them up or move them between devices.

## Using the planner

1. **Model & precision.** Choose a model (closed models are flagged and use placeholder sizes) and a precision: FP16/BF16, FP8/INT8, FP4 or FP32. The *Application / purpose* preset fills in typical sequence lengths. You can edit model figures to describe a fine-tune or variant.
2. **Workload.** Set input/output tokens (0–8192), concurrent users (1–10,000,000), target tokens/s per user (shown as ms per token), an optional time-to-first-token target and a peak load factor.
3. **Hardware.** Choose the GPU, max memory utilisation, GPUs per server, redundancy, how to rank the options, and whether throughput is calibrated to benchmarks (default) or theoretical.
4. **Infrastructure details** *(optional, collapsed)*. Rack height, cooling, rack power limit, racks per row, GPU fabric (auto / always / never), oversubscription, link speed, InfiniBand or Ethernet, and tick boxes for what goes in the parts list (front-end network, management network, optics, PDUs, blanking panels). The defaults suit most users.
5. **Custom models & GPUs** *(optional, collapsed)*. See below.
6. **Cost assumptions** *(optional, rough)*. Set the electricity price, ownership period, utilisation, maintenance rate and the selected GPU's price range.
7. **Generate report.** It shows the recommendation, KPIs, warnings, estimate breakdown, **racks, network & drawings** (rack elevation, network diagram, parts list), hardware spec, rough cost, a comparison of all GPUs, and the method with the calibration data.
8. **Save as scenario.** Save one scenario per workload. Then use **Compare selected** or **Build plan from selected**.
9. **Export.** Excel (with Infrastructure and Calibration sheets), CSV, Print / Save PDF (drawings included), SVG drawings, or Copy summary.

## Python engine & Jupyter notebook

`python/pangolin_planner.py` is a line-by-line port of the web app's engine (`js/engine.js`). It reads the **same** `js/data.js`, and `tests/test_parity.py` runs both on 60 random scenarios across all GPUs (1,320 estimates, including racks, network and parts) and checks they agree. It uses the same input format as the web app, so scenarios exported from the browser load directly:

```python
import sys; sys.path.insert(0, "python")
import pangolin_planner as pp

inp = pp.default_inputs(model="glm53", prec="FP8", users=1000, tps=30, gpu="b300", gps=8, redund="n1")
R = pp.compute_all(inp)
print(R["best"]["gpu"]["name"], R["best"]["gpus"])
pp.comparison_table(R)                                   # pandas DataFrame, all GPUs
pp.sweep(inp, "users", [100, 1000, 10000], gpus=["h200", "b300"])
pp.plan(pp.load_scenarios("pangolin-gpu-planner-scenarios.json"))   # from the web app
pp.parts_table(R["sel"])                                # racks, network, parts
pp.calibration_table()                                   # benchmark vs. model
```

Command line: `python python/pangolin_planner.py llama31-8b h100 500`

The notebook [`notebooks/pangolin_gpu_planner.ipynb`](notebooks/pangolin_gpu_planner.ipynb) walks through the data tables, a single estimate, GPU comparison charts, user-count and precision sweeps, a multi-workload plan, cost sensitivity, Excel export, and the v3 latency, calibration and infrastructure features.

## How the estimates work

| Step | Rule |
|---|---|
| Weights | total parameters × bytes/param (FP32 4, FP16 2, FP8 1, FP4 0.5). MoE models keep **all** experts in memory. |
| KV cache | KV/token × (input + output tokens) × users, plus any fixed per-user state for linear-attention models (Kimi K3.x, Qwen 3.8). FP4 runs use an FP8 KV cache. +10% runtime overhead. |
| GPUs per copy | Smallest power-of-two tensor-parallel group that holds the weights, widened if needed to reach the speed target. Larger groups are also tried and the cheapest total is kept. |
| Replicas | Add copies until memory, per-user speed (bandwidth-bound decode at 70% of HBM bandwidth), compute (decode at 40% and prompt processing at 50% of dense TFLOPS, × the calibration factor) and the time-to-first-token target are all satisfied. |
| Peak / redundancy | Users × peak factor; then spare GPUs (N+1 = one server's worth, rounded to whole copies). |
| GPUs per server | Capped at 8 for PCIe/SXM/OAM servers and 72 for NVL72 racks. |
| Host RAM | Minimum ≈0.85×, recommended 2× GPU memory per server (capped at 4 TB per 8 GPUs). NVL72 uses Grace/Vera LPDDR5X. |
| Racks | Servers per rack = the smaller of (free rack units ÷ server height) and (rack power limit ÷ server kW). Power limit by cooling: air 25 kW, rear-door heat exchanger 50 kW, liquid 140 kW. NVL72 systems are one rack each. Floor area = racks × 0.72 m² × 2.5 for aisles. |
| Network | One fabric card per GPU; rail-optimised leaf/spine on 51.2 Tb/s switches (3-tier when needed). Fabric included automatically only when a model copy spans servers. Two top-of-rack switches and one management switch per rack. |
| Power | Server power from typical vendor systems (e.g. DGX H100 10.2 kW, DGX B200 14.3 kW, scaled to GPUs per server) + network equipment, × PUE 1.3 |
| Time to first token | Prefill time for one prompt on one copy (2 × active params × input tokens ÷ copy TFLOPS × 50% × calibration), ÷ (1 − compute load) for queueing |

All constants live in `js/data.js` → `constants`. Not modelled: prefix caching, speculative decoding, disaggregated prefill/decode, multi-LoRA and autoscaling. Treat results as planning estimates and validate them with vendor benchmarks or a pilot.

## Benchmark calibration

The analytical model assumes fixed efficiencies, but real GPUs reach different fractions of their datasheet speed. So the planner compares its own throughput prediction with **published MLPerf Inference results** (offline scenario, output tokens/s per GPU) and scales each GPU's usable compute by **measured ÷ modelled**:

| GPU | Benchmark | Factor |
|---|---|---|
| H200 | Llama-2-70B FP8 (v5.1) | 1.24 |
| B200 | Llama-2-70B FP4 (v5.0) | 0.86 |
| MI355X | Llama-2-70B FP4 (v6.0) | 0.80 |
| GB200 NVL72 | Llama-2-70B FP4 | 0.76 |
| GB300 NVL72 | Llama-2-70B and Llama-3.1-405B FP4 (v5.1, v6.0) | 0.49 |
| MI300X | Llama-2-70B FP8 (v5.1) | 0.41 |
| L40S | Llama-2-70B FP8 (v4.1) | 0.37 |

- Several results for one GPU are combined with a geometric mean; factors are clamped to 0.35–1.5.
- GPUs without results borrow a reference GPU from the same family (e.g. H100 uses H200); families with no data (Ampere) use the median (≈0.76).
- Every report lists the benchmarks, the modelled figure, the ratio and a link to the source. Choose **Throughput model → Theoretical** (or `calib=False` in Python) to switch it off.
- MLPerf submissions are tuned vendor runs, so real deployments may be slower. The Llama-2-70B input length is taken as ≈300 tokens (the MLPerf dataset average).

## Racks, network & drawings

Every report has a **Racks, network & drawings** card with a one-line summary (e.g. *16 compute + 1 network racks in 2 rows · 21.7 kW per rack · air cooling · GPU fabric 6 switches, 2-tier*) and three collapsible parts:

- **Rack elevation:** front view of a typical compute rack, with servers, top-of-rack and management switches, patch panel and blanking at their rack-unit positions, plus GPUs, kW, weight and rack units used.
- **Network diagram:** the rail-optimised GPU fabric (spines → rail leaves → racks), or the front-end network when each model copy fits in one server.
- **Parts list:** servers, racks, switches by tier, network cards, cables (copper in-rack, optical between racks), optics, PDUs and blanking panels.

Both drawings carry a **"Planning drawing – not for construction"** title block and download as SVG; they are included in Print / Save PDF. Change rack, cooling and network options, or untick components, under **Infrastructure details**. Unticked items drop out of the drawings, parts list and power.

## Data model & updating data

**`js/data.js` is the single source of truth** for the web app, Python engine, notebook and tests. Everything after `window.PLANNER_DATA =` must remain **strict JSON**.

| Section | Fields |
|---|---|
| `models[]` | `id`, `name`, `total`, `active` (billions), `kv` (KiB/token at FP16), `state` (MB/user), `open`, `est` (placeholder size), `stateEst`, `kvEst`, `note`, **`src`**, **`checked`** (YYYY-MM) |
| `gpus[]` | `id`, `name`, `vendor`, `arch`, `form` (PCIe/SXM/OAM/NVL72), `mem` (usable GB), `memRaw`, `bw` (GB/s), `fp16`/`fp8`/`fp4`/`fp32` (dense TFLOPS; `fp4: 0` = no native FP4; `fp32` = TF32), `tdp` (W), `fp8native`, `price` [low, high] USD, `prelim`, `note`, `family` (for calibration), `chassis` {`u`, `gpus`, `kw`, `kg`, `cooling`, `nic`}, **`src`**, `chassisSrc`, **`checked`** |
| `benchmarks[]` | `id`, `gpu`, `model`, `prec`, `isl`, `osl`, `measured` (output tok/s per GPU), `source`, `url`, `date` |
| `calibration` | clamp range, offline utilisation, reference GPU per family |
| `facility`, `network` | rack sizes, power limits by cooling, footprint, switch sizes and power, port counts |
| `constants` | efficiencies, overheads, PUE, host RAM ratios, cost factors |
| `serverBaseCostPer8` | server cost excluding GPUs, per 8 GPU slots, by form factor |

Every model, GPU and benchmark carries a **source** and a **last checked** month. `scripts/data_tool.py` keeps the data tidy:

```bash
python scripts/data_tool.py validate           # required fields, unique ids, ranges, dates, benchmark references (runs in CI)
python scripts/data_tool.py stale --months 6   # entries not checked recently
python scripts/data_tool.py export-csv data/   # models.csv, gpus.csv, benchmarks.csv for editing in a spreadsheet
python scripts/data_tool.py import-csv data/   # write them back into js/data.js
python scripts/data_tool.py format             # one entry per line, stable diffs
python scripts/data_tool.py glossary-md        # regenerate docs/GLOSSARY.md
```

To add a GPU or model, add one line to the array (or a CSV row), bump `dataDate`, run `validate` and `pytest`, and bump `CACHE` in `sw.js` so installed apps refresh. Data was last reviewed **December 2026**. A monthly GitHub Action (`data-check.yml`) validates the data and lists entries due for review; data updates arrive as **pull requests for a person to review** and never merge automatically. Prices and preliminary specs (Rubin) go out of date fastest.

## Custom models & GPUs

Open **Custom models & GPUs** in the planner to add your own entries without editing code. Start from an existing model or GPU, change the figures (e.g. a fine-tune's parameter count, or a new GPU's memory, bandwidth, TFLOPS, power and price), and click **Add**. Custom entries:

- are kept in this browser only (local storage), and can be exported and imported as JSON. Scenario exports include them too.
- are tagged **user-supplied** in dropdowns, reports and comparisons, with a warning that the figures haven't been checked
- borrow benchmark calibration from the GPU family they started from

In Python: `pp.add_custom(models=[...], gpus=[...])`, or `pp.load_scenarios()` on an exported file.

## Glossary

Technical terms in the app have an ⓘ with a one- or two-sentence plain-English explanation, for readers without a network or data-centre background. The 41 terms (tokens, KV cache, tensor parallel, NVLink, leaf/spine, oversubscription, PUE, …) live in one file, `js/glossary.js`, which also generates [docs/GLOSSARY.md](docs/GLOSSARY.md). Switch the icons off with **Explain terms** in the header.

## Cost estimates: caveat emptor

> ⚠️ **All cost figures are rough indicative ranges for early budgeting and relative comparison only.** GPU, server, network and energy prices change quickly and vary with supplier, volume, contract terms, region, configuration and availability. Figures may be wrong by **±30–50% or more**. They are **not quotes**. Excluded: facility build-out, cooling plant, software licences, staffing, taxes and financing. Always get vendor quotes.

## Project structure

```
├── index.html               Web app (open directly or serve)
├── css/styles.css           Styles (screen + print)
├── js/data.js               ★ Models, GPUs, benchmarks, assumptions (shared with Python)
├── js/engine.js             Estimation engine (no UI; also runs in Node)
├── js/diagrams.js           Rack elevation and network diagram (SVG)
├── js/glossary.js           Plain-English explanations of terms
├── js/app.js                UI, reports, scenarios, plans, custom data, exports
├── manifest.webmanifest     PWA manifest
├── sw.js                    Service worker (offline cache)
├── icons/                   App icons (SVG, PNG, maskable)
├── python/pangolin_planner.py   Python port of the engine
├── notebooks/pangolin_gpu_planner.ipynb
├── scripts/data_tool.py     Validate, CSV round-trip, stale check, glossary docs
├── tests/                   Regression tests + JS/Python parity (pytest, needs Node)
├── docs/                    Screenshots, QR codes, GLOSSARY.md
├── .github/workflows/       pages.yml (deploy), tests.yml (CI), data-check.yml (monthly)
├── ROADMAP.md
├── requirements.txt
├── CHANGELOG.md · CONTRIBUTING.md · LICENSE
```

## Deploying to GitHub Pages

1. Push this folder to the `main` branch of `bobroberts2639/Pangolin-GPU-Capacity-Planner`.
2. Go to **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. The **Deploy to GitHub Pages** workflow publishes the app to
   `https://bobroberts2639.github.io/Pangolin-GPU-Capacity-Planner/`. The QR codes in `docs/qr/` point there.

(Alternatively choose *Deploy from a branch → main / root*. The `.nojekyll` file makes sure all files are served.)

```bash
git init
git add .
git commit -m "Pangolin GPU Planner v3.0.0"
git branch -M main
git remote add origin https://github.com/bobroberts2639/Pangolin-GPU-Capacity-Planner.git
git push -u origin main
```

## Development & tests

```bash
pip install -r requirements.txt
python scripts/data_tool.py validate                # data checks
pytest -q tests                                     # regression tests + JS/Python parity (needs Node.js)
jupyter nbconvert --execute --to notebook notebooks/pangolin_gpu_planner.ipynb --output /tmp/out.ipynb
python -m http.server 8000                          # test the PWA / offline mode
```

If you change the engine in `js/engine.js`, make the same change in `python/pangolin_planner.py`; the parity test will catch any difference. Update the reference values in `tests/test_engine.py` if results change on purpose. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Limitations

- Estimates **inference** only, not training or fine-tuning.
- Closed-model sizes (GPT, Gemini, Claude, Grok, Muse Wonder/Ember) are **placeholders**. Those models are API-only and can't normally be self-hosted.
- Throughput is an analytical estimate, calibrated against a small set of public benchmarks. Real numbers depend on the serving engine (vLLM, SGLang, TensorRT-LLM), kernels, batching policy and network fabric.
- Rack, network and floor figures are planning counts from typical systems, not a design. Drawings are marked "not for construction"; engage your facility and network teams before ordering.
- Rubin figures are preliminary, and the B300 FP4 figure varies by source (13.5–15 PFLOPS dense).

## Roadmap & future improvements

Planned work and items for evaluation are kept in [ROADMAP.md](ROADMAP.md). Reminders for upcoming versions:

- **Redundancy and resiliency, going forward:** every new feature is checked for how it handles failure. To evaluate next: failure domains across racks, A/B power, cooling and network spares, a spares pool, multi-site plans and a resiliency summary in each report.
- **v3.1:** extra network diagrams, rear rack view, draw.io export, more benchmarks.
- **v3.2:** Nautobot integration (export a plan to populate a new or existing Nautobot database).
- **v3.3:** NetBox integration (export a plan to populate a new or existing NetBox database).
- **v3.4:** a light **build tier** selector (Lean → Premium) with an optional budget cap, and a subtle colour refresh (orange or purple accent in place of green).

Suggestions are welcome as GitHub issues.

## License

[MIT](LICENSE). Model and product names are trademarks of their respective owners. The project is not affiliated with or endorsed by NVIDIA, AMD or any model provider.
