/* Pangolin GPU Planner – shared data & assumptions (single source of truth).
 * Used by the web app (index.html) AND the Python engine / notebook (python/pangolin_planner.py).
 * Everything after 'window.PLANNER_DATA =' up to the final ';' must stay STRICT JSON so Python can parse it.
 * Edit by hand or with scripts/data_tool.py (CSV export/import, validation). Every model, GPU and benchmark
 * carries a source ('src') and the month it was last checked ('checked'). Prices are rough indicative USD
 * ranges – see the cost caveat. Fields are documented in README.md#data-model.
 */
window.PLANNER_DATA = {
  "version": "3.0.1",
  "dataDate": "December 2026",
  "constants": {
    "overhead": 0.1,
    "bwEff": 0.7,
    "mfuDecode": 0.4,
    "mfuPrefill": 0.5,
    "pue": 1.3,
    "hostRamMin": 0.85,
    "hostRamRec": 2,
    "hostRamCapPer8": 4096,
    "coresPerGPU": 16,
    "netLo": 0.1,
    "netHi": 0.2,
    "drawLo": 0.6,
    "drawHi": 0.85
  },
  "bytesPerParam": {
    "FP32": 4,
    "FP16": 2,
    "FP8": 1,
    "FP4": 0.5
  },
  "kvBytes": {
    "FP32": 4,
    "FP16": 2,
    "FP8": 1,
    "FP4": 1
  },
  "precisionLabels": {
    "FP16": "FP16 / BF16",
    "FP8": "FP8 / INT8",
    "FP4": "FP4",
    "FP32": "FP32"
  },
  "ramSteps": [
    64,
    128,
    256,
    384,
    512,
    768,
    1024,
    1536,
    2048,
    3072,
    4096,
    6144,
    8192,
    12288,
    16384
  ],
  "maxGpusPerServer": {
    "PCIe": 8,
    "SXM": 8,
    "OAM": 8,
    "NVL72": 72
  },
  "serverBaseCostPer8": {
    "PCIe": [
      25000,
      60000
    ],
    "SXM": [
      80000,
      150000
    ],
    "OAM": [
      80000,
      150000
    ],
    "NVL72": [
      0,
      0
    ]
  },
  "facility": {
    "rackUnits": [
      42,
      48,
      52
    ],
    "defaultRackU": 42,
    "coolingCapKW": {
      "air": 25,
      "rdhx": 50,
      "liquid": 140
    },
    "rackFootprintM2": 0.72,
    "aisleFactor": 2.5,
    "rackEmptyKg": 150,
    "deviceKg": 15,
    "racksPerRow": 10,
    "note": "Planning values. Rack power caps: air ≈25 kW, rear-door heat exchanger ≈50 kW, direct liquid cooling ≈140 kW (NVL72 racks ≈120–190 kW)."
  },
  "network": {
    "switchTbps": 51.2,
    "switchTbpsFast": 102.4,
    "switchU": 2,
    "switchKW": 1.8,
    "torKW": 0.6,
    "mgmtKW": 0.1,
    "frontEndGbps": {
      "ampere": 100,
      "ada": 100,
      "hopper": 200,
      "blackwell": 200,
      "blackwell-ultra": 400,
      "rubin": 400,
      "cdna3": 200,
      "cdna4": 400
    },
    "frontEndPortsPerServer": 2,
    "torPorts": 32,
    "mgmtPorts": 48,
    "nvlinkTraysPerRack": 9,
    "note": "Rough planning counts: two-tier rail-optimised leaf/spine (three-tier beyond one spine layer). One fabric NIC per GPU."
  },
  "calibration": {
    "note": "Compute efficiency is scaled per GPU by measured ÷ modelled throughput on published benchmarks (theoretical engine, offline/max-throughput settings). GPUs without results borrow the factor of a reference GPU of the same family; families without data use the median factor. Llama-2-70B input length assumed ≈300 tokens (MLPerf caps inputs at 1,024; mean output ≈295).",
    "clamp": [
      0.35,
      1.5
    ],
    "offlineUtil": 0.95,
    "familyReference": {
      "ampere": null,
      "ada": "l40s",
      "hopper": "h200",
      "blackwell": "b200",
      "blackwell-ultra": "gb300",
      "rubin": "gb300",
      "cdna3": "mi300x",
      "cdna4": "mi355x"
    }
  },
  "models": [
    {"id": "mistral7b", "name": "Mistral-7B-v0.3", "total": 7.25, "active": 7.25, "kv": 128, "open": true, "note": "Dense, 32 layers, GQA 8 KV heads.", "src": "Model card / config.json", "checked": "2026-12"},
    {"id": "llama2-7b", "name": "Llama-2-7B", "total": 6.74, "active": 6.74, "kv": 512, "open": true, "note": "Dense, 32 layers, MHA (no GQA), so it has a large KV cache.", "src": "Model card / config.json", "checked": "2026-12"},
    {"id": "llama2-13b", "name": "Llama-2-13B", "total": 13, "active": 13, "kv": 800, "open": true, "note": "Dense, 40 layers, MHA.", "src": "Model card / config.json", "checked": "2026-12"},
    {"id": "llama3-8b", "name": "Llama-3-8B", "total": 8.03, "active": 8.03, "kv": 128, "open": true, "note": "Dense, 32 layers, GQA 8 KV heads.", "src": "Model card / config.json", "checked": "2026-12"},
    {"id": "llama31-8b", "name": "Llama-3.1-8B", "total": 8.03, "active": 8.03, "kv": 128, "open": true, "note": "Dense, 32 layers, GQA 8 KV heads, 128K context.", "src": "Model card / config.json", "checked": "2026-12"},
    {"id": "llama2-70b", "name": "Llama-2-70B", "total": 68.98, "active": 68.98, "kv": 320, "open": true, "note": "Dense, 80 layers, GQA 8 KV heads. MLPerf Inference reference model (benchmark calibration).", "src": "Model card / config.json", "checked": "2026-12"},
    {"id": "llama31-70b", "name": "Llama-3.1-70B", "total": 70.55, "active": 70.55, "kv": 320, "open": true, "note": "Dense, 80 layers, GQA 8 KV heads, 128K context.", "src": "Model card / config.json", "checked": "2026-12"},
    {"id": "llama31-405b", "name": "Llama-3.1-405B", "total": 405.85, "active": 405.85, "kv": 504, "open": true, "note": "Dense, 126 layers, GQA 8 KV heads, 128K context. MLPerf Inference reference model.", "src": "Model card / config.json", "checked": "2026-12"},
    {"id": "deepseek-r1", "name": "DeepSeek-R1", "total": 671, "active": 37, "kv": 68.6, "open": true, "note": "MoE, 671B total / 37B active, 61 layers with MLA compressed KV (≈69 KiB/token). Reasoning model: long outputs.", "src": "Model card / config.json", "checked": "2026-12"},
    {"id": "gpt61-terra", "name": "GPT-6.1-Terra", "total": 1200, "active": 60, "kv": 100, "open": false, "est": true, "note": "OpenAI proprietary model, API only.", "src": "Placeholder estimate – size not published by the vendor", "checked": "2026-11"},
    {"id": "gpt62-sol", "name": "GPT-6.2-Sol", "total": 800, "active": 40, "kv": 100, "open": false, "est": true, "note": "OpenAI proprietary model, API only.", "src": "Placeholder estimate – size not published by the vendor", "checked": "2026-11"},
    {"id": "gpt62-astra", "name": "GPT-6.2-Astra", "total": 2000, "active": 100, "kv": 120, "open": false, "est": true, "note": "OpenAI proprietary flagship, API only.", "src": "Placeholder estimate – size not published by the vendor", "checked": "2026-11"},
    {"id": "gpt6-luna", "name": "GPT-6-Luna", "total": 300, "active": 15, "kv": 60, "open": false, "est": true, "note": "OpenAI proprietary model, API only.", "src": "Placeholder estimate – size not published by the vendor", "checked": "2026-11"},
    {"id": "kimi-k31", "name": "Kimi K3.1-Pro", "total": 2780, "active": 104, "kv": 27, "state": 434, "stateEst": true, "open": true, "note": "MoE, 2.78T total / 104B active. 93 layers: 69 KDA linear-attention + 24 gated MLA. The KV cache is small (MLA layers only), but each user also holds a fixed recurrent state in the KDA layers. That state is estimated at ~434 MB (FP32, assumes 96 heads × 128²). Ships natively as MXFP4 weights (~1.4 TB).", "src": "Moonshot model card; SGLang K3 architecture notes; recurrent state estimated", "checked": "2026-12"},
    {"id": "qwen38-27b", "name": "Qwen 3.8-27B", "total": 27, "active": 27, "kv": 64, "state": 75, "open": true, "note": "Dense 27B, 64 layers: 48 Gated DeltaNet (fixed state) + 16 full-attention layers (4 KV heads × 256 dim), so KV = 64 KiB/token. The DeltaNet state is ≈75 MB per user (BF16).", "src": "Qwen 3.8-27B model card (layer layout)", "checked": "2026-11"},
    {"id": "qwen4-max", "name": "Qwen 4-Max", "total": 2728, "active": 71, "kv": 60, "open": false, "kvEst": true, "note": "MoE, 2.4T backbone + 328B N-gram embeddings, 71B active (published by Qwen). API only, no open weights. KV size estimated.", "src": "Qwen announcement (parameter counts); KV estimated", "checked": "2026-11"},
    {"id": "glm53", "name": "GLM-5.3", "total": 754, "active": 40, "kv": 88, "open": true, "note": "Estimated from the published GLM-5/5.1 architecture (754B total / 40B active, MLA-style compressed KV). GLM-5.3 is assumed to be the same.", "src": "GLM-5/5.1 published architecture (assumed for 5.3)", "checked": "2026-11"},
    {"id": "deepseek-v41", "name": "DeepSeek V4.1 (Flash)", "total": 748, "active": 16, "kv": 3.125, "open": true, "note": "MoE, 552B backbone + 196B Engram memory, 16B active at decode. Very small KV cache (≈3 KiB/token). The Engram tables can be offloaded to host RAM.", "src": "DeepSeek V4.1 model card", "checked": "2026-11"},
    {"id": "muse-spark-open", "name": "Muse Spark Open", "total": 816, "active": 42, "kv": 248, "open": true, "note": "Meta open-weight MoE (Oct 2026), 816B total / 42B active, 62 layers, GQA 16 KV heads × 64 dim, 1M context. Muse Model License (separate agreement for API providers above $20M revenue). BF16 and NVFP4 checkpoints.", "src": "https://huggingface.co/meta-models/Muse-Spark-Open-816B-A42B", "checked": "2026-12"},
    {"id": "inkling2-small", "name": "Inkling 2 Small", "total": 594, "active": 17, "kv": 32, "state": 168, "open": true, "note": "Thinking Machines MoE (weights Nov 2026, Apache 2.0), 594B total / 17B active, 384 experts (8 active). 48 layers: 8 global GQA layers (8 KV heads × 128) give 32 KiB/token; 40 sliding-window layers (1,024-token window) add a fixed ≈168 MB per user at FP16 (counted as state). Native NVFP4 weights (≈394 GB), 1M context.", "src": "https://huggingface.co/thinkingmachines/Inkling-2-Small/blob/main/config.json", "checked": "2026-12"},
    {"id": "ergo", "name": "Amazon Ergo", "total": 1100, "active": 55, "kv": 100, "kvEst": true, "open": true, "note": "AWS open-weight MoE (Dec 2026), 1.1T total / 55B active, 256 routed experts (8 active) + 1 shared, 1M context. Amazon Ergo Open-Weights License. MXFP4 (≈626 GB), MXFP8 and BF16 checkpoints. Attention layout not checked yet, so the KV size is a placeholder estimate.", "src": "https://huggingface.co/Amazon-FMR/Ergo (parameter counts); KV estimated", "checked": "2026-12"},
    {"id": "grok47", "name": "Grok 4.7", "total": 2000, "active": 100, "kv": 120, "open": false, "est": true, "note": "xAI proprietary model, API only.", "src": "Placeholder estimate – size not published by the vendor", "checked": "2026-11"},
    {"id": "muse-ember", "name": "Muse – Ember", "total": 200, "active": 15, "kv": 60, "open": false, "est": true, "note": "Meta proprietary model (Meta Model API).", "src": "Placeholder estimate – size not published by the vendor", "checked": "2026-11"},
    {"id": "muse-wonder", "name": "Muse – Wonder", "total": 1500, "active": 80, "kv": 100, "open": false, "est": true, "note": "Meta proprietary model. Meta has not disclosed its size.", "src": "Placeholder estimate – size not published by the vendor", "checked": "2026-11"},
    {"id": "muse-wonder-full", "name": "Muse – Wonder-Full", "total": 3000, "active": 150, "kv": 120, "open": false, "est": true, "note": "Meta proprietary model. Meta has not disclosed its size.", "src": "Placeholder estimate – size not published by the vendor", "checked": "2026-11"},
    {"id": "gem4-h", "name": "Gemini 4 – Hydrogen", "total": 150, "active": 10, "kv": 60, "open": false, "est": true, "note": "Google proprietary model, API only.", "src": "Placeholder estimate – size not published by the vendor", "checked": "2026-11"},
    {"id": "gem4-n", "name": "Gemini 4 – Neon", "total": 600, "active": 35, "kv": 80, "open": false, "est": true, "note": "Google proprietary model, API only.", "src": "Placeholder estimate – size not published by the vendor", "checked": "2026-11"},
    {"id": "gem4-c", "name": "Gemini 4 – Carbon", "total": 2500, "active": 120, "kv": 120, "open": false, "est": true, "note": "Google proprietary model, API only.", "src": "Placeholder estimate – size not published by the vendor", "checked": "2026-11"},
    {"id": "claude-haiku", "name": "Claude – Haiku", "total": 200, "active": 20, "kv": 60, "open": false, "est": true, "note": "Anthropic proprietary model, API only.", "src": "Placeholder estimate – size not published by the vendor", "checked": "2026-11"},
    {"id": "claude-sonnet", "name": "Claude – Sonnet", "total": 800, "active": 50, "kv": 100, "open": false, "est": true, "note": "Anthropic proprietary model, API only.", "src": "Placeholder estimate – size not published by the vendor", "checked": "2026-11"},
    {"id": "claude-opus", "name": "Claude – Opus", "total": 2000, "active": 100, "kv": 120, "open": false, "est": true, "note": "Anthropic proprietary model, API only.", "src": "Placeholder estimate – size not published by the vendor", "checked": "2026-11"},
    {"id": "claude-fable", "name": "Claude – Fable", "total": 4000, "active": 200, "kv": 150, "open": false, "est": true, "note": "Anthropic proprietary model, API only.", "src": "Placeholder estimate – size not published by the vendor", "checked": "2026-11"}
  ],
  "gpus": [
    {"id": "a10", "name": "NVIDIA A10", "vendor": "NVIDIA", "arch": "Ampere", "family": "ampere", "form": "PCIe", "mem": 24, "bw": 600, "fp16": 125, "fp8": 250, "fp4": 0, "fp32": 62, "tdp": 150, "fp8native": false, "price": [2000, 4000], "chassis": {"u": 4, "gpus": 8, "kw": 3.2, "kg": 45, "cooling": "air", "nic": 100}, "src": "Vendor datasheet (specs); third-party price guides (indicative prices)", "chassisSrc": "Typical vendor platform (approximate)", "checked": "2026-12"},
    {"id": "a30", "name": "NVIDIA A30", "vendor": "NVIDIA", "arch": "Ampere", "family": "ampere", "form": "PCIe", "mem": 24, "bw": 933, "fp16": 165, "fp8": 330, "fp4": 0, "fp32": 82, "tdp": 165, "fp8native": false, "price": [4000, 7000], "chassis": {"u": 4, "gpus": 8, "kw": 3.4, "kg": 45, "cooling": "air", "nic": 100}, "src": "Vendor datasheet (specs); third-party price guides (indicative prices)", "chassisSrc": "Typical vendor platform (approximate)", "checked": "2026-12"},
    {"id": "a40", "name": "NVIDIA A40", "vendor": "NVIDIA", "arch": "Ampere", "family": "ampere", "form": "PCIe", "mem": 48, "bw": 696, "fp16": 150, "fp8": 300, "fp4": 0, "fp32": 75, "tdp": 300, "fp8native": false, "price": [4000, 7000], "chassis": {"u": 4, "gpus": 8, "kw": 4.5, "kg": 50, "cooling": "air", "nic": 200}, "src": "Vendor datasheet (specs); third-party price guides (indicative prices)", "chassisSrc": "Typical vendor platform (approximate)", "checked": "2026-12"},
    {"id": "a100", "name": "NVIDIA A100 80GB", "vendor": "NVIDIA", "arch": "Ampere", "family": "ampere", "form": "SXM", "mem": 80, "bw": 2039, "fp16": 312, "fp8": 624, "fp4": 0, "fp32": 156, "tdp": 400, "fp8native": false, "price": [8000, 17000], "chassis": {"u": 6, "gpus": 8, "kw": 6.5, "kg": 123, "cooling": "air", "nic": 200}, "src": "Vendor datasheet (specs); third-party price guides (indicative prices)", "chassisSrc": "Typical vendor platform (approximate)", "checked": "2026-12"},
    {"id": "l4", "name": "NVIDIA L4", "vendor": "NVIDIA", "arch": "Ada", "family": "ada", "form": "PCIe", "mem": 24, "bw": 300, "fp16": 121, "fp8": 242, "fp4": 0, "fp32": 60, "tdp": 72, "fp8native": true, "price": [2000, 3500], "chassis": {"u": 2, "gpus": 8, "kw": 1.6, "kg": 30, "cooling": "air", "nic": 100}, "src": "Vendor datasheet (specs); third-party price guides (indicative prices)", "chassisSrc": "Typical vendor platform (approximate)", "checked": "2026-12"},
    {"id": "l40", "name": "NVIDIA L40", "vendor": "NVIDIA", "arch": "Ada", "family": "ada", "form": "PCIe", "mem": 48, "bw": 864, "fp16": 181, "fp8": 362, "fp4": 0, "fp32": 90, "tdp": 300, "fp8native": true, "price": [6000, 9000], "chassis": {"u": 4, "gpus": 8, "kw": 4.5, "kg": 50, "cooling": "air", "nic": 200}, "src": "Vendor datasheet (specs); third-party price guides (indicative prices)", "chassisSrc": "Typical vendor platform (approximate)", "checked": "2026-12"},
    {"id": "l40s", "name": "NVIDIA L40S", "vendor": "NVIDIA", "arch": "Ada", "family": "ada", "form": "PCIe", "mem": 48, "bw": 864, "fp16": 362, "fp8": 733, "fp4": 0, "fp32": 183, "tdp": 350, "fp8native": true, "price": [7000, 11000], "chassis": {"u": 4, "gpus": 8, "kw": 5.0, "kg": 50, "cooling": "air", "nic": 200}, "src": "Vendor datasheet (specs); third-party price guides (indicative prices)", "chassisSrc": "Typical vendor platform (approximate)", "checked": "2026-12"},
    {"id": "h100", "name": "NVIDIA H100 SXM", "vendor": "NVIDIA", "arch": "Hopper", "family": "hopper", "form": "SXM", "mem": 80, "bw": 3350, "fp16": 989, "fp8": 1979, "fp4": 0, "fp32": 495, "tdp": 700, "fp8native": true, "price": [25000, 40000], "chassis": {"u": 8, "gpus": 8, "kw": 10.2, "kg": 130, "cooling": "air", "nic": 400}, "src": "Vendor datasheet (specs); third-party price guides (indicative prices)", "chassisSrc": "NVIDIA DGX H100/H200 user guide (8U, 10.2 kW, 130 kg)", "checked": "2026-12"},
    {"id": "h100pcie", "name": "NVIDIA H100 PCIe", "vendor": "NVIDIA", "arch": "Hopper", "family": "hopper", "form": "PCIe", "mem": 80, "bw": 2000, "fp16": 756, "fp8": 1513, "fp4": 0, "fp32": 378, "tdp": 350, "fp8native": true, "price": [22000, 32000], "chassis": {"u": 4, "gpus": 8, "kw": 4.8, "kg": 55, "cooling": "air", "nic": 400}, "src": "Vendor datasheet (specs); third-party price guides (indicative prices)", "chassisSrc": "Typical vendor platform (approximate)", "checked": "2026-12"},
    {"id": "h100nvl", "name": "NVIDIA H100 NVL", "vendor": "NVIDIA", "arch": "Hopper", "family": "hopper", "form": "PCIe", "mem": 94, "bw": 3900, "fp16": 835, "fp8": 1671, "fp4": 0, "fp32": 418, "tdp": 400, "fp8native": true, "price": [25000, 35000], "note": "PCIe card with NVLink bridge (pairs).", "chassis": {"u": 4, "gpus": 8, "kw": 5.2, "kg": 55, "cooling": "air", "nic": 400}, "src": "Vendor datasheet (specs); third-party price guides (indicative prices)", "chassisSrc": "Typical vendor platform (approximate)", "checked": "2026-12"},
    {"id": "h200", "name": "NVIDIA H200 SXM", "vendor": "NVIDIA", "arch": "Hopper", "family": "hopper", "form": "SXM", "mem": 141, "bw": 4800, "fp16": 989, "fp8": 1979, "fp4": 0, "fp32": 495, "tdp": 700, "fp8native": true, "price": [30000, 55000], "chassis": {"u": 8, "gpus": 8, "kw": 10.2, "kg": 130, "cooling": "air", "nic": 400}, "src": "Vendor datasheet (specs); third-party price guides (indicative prices)", "chassisSrc": "NVIDIA DGX H100/H200 user guide (8U, 10.2 kW, 130 kg)", "checked": "2026-12"},
    {"id": "h200nvl", "name": "NVIDIA H200 NVL", "vendor": "NVIDIA", "arch": "Hopper", "family": "hopper", "form": "PCIe", "mem": 141, "bw": 4800, "fp16": 835, "fp8": 1671, "fp4": 0, "fp32": 418, "tdp": 600, "fp8native": true, "price": [28000, 40000], "note": "PCIe card, 600 W, 2- or 4-way NVLink bridge.", "chassis": {"u": 4, "gpus": 8, "kw": 7.0, "kg": 60, "cooling": "air", "nic": 400}, "src": "Vendor datasheet (specs); third-party price guides (indicative prices)", "chassisSrc": "Typical vendor platform (approximate)", "checked": "2026-12"},
    {"id": "h800", "name": "NVIDIA H800", "vendor": "NVIDIA", "arch": "Hopper", "family": "hopper", "form": "SXM", "mem": 80, "bw": 3350, "fp16": 989, "fp8": 1979, "fp4": 0, "fp32": 495, "tdp": 700, "fp8native": true, "price": [25000, 40000], "note": "China-market Hopper with reduced NVLink bandwidth (400 GB/s), so multi-GPU tensor parallelism scales less well.", "chassis": {"u": 8, "gpus": 8, "kw": 10.2, "kg": 130, "cooling": "air", "nic": 400}, "src": "Vendor datasheet (specs); third-party price guides (indicative prices)", "chassisSrc": "Typical vendor platform (approximate)", "checked": "2026-12"},
    {"id": "b100", "name": "NVIDIA B100", "vendor": "NVIDIA", "arch": "Blackwell", "family": "blackwell", "form": "SXM", "mem": 192, "bw": 8000, "fp16": 1750, "fp8": 3500, "fp4": 7000, "fp32": 875, "tdp": 700, "fp8native": true, "price": [30000, 45000], "note": "Limited availability; most Blackwell volume shipped as B200/GB200.", "chassis": {"u": 10, "gpus": 8, "kw": 12.0, "kg": 140, "cooling": "air", "nic": 400}, "src": "Vendor datasheet (specs); third-party price guides (indicative prices)", "chassisSrc": "Typical vendor platform (approximate)", "checked": "2026-12"},
    {"id": "b200", "name": "NVIDIA B200", "vendor": "NVIDIA", "arch": "Blackwell", "family": "blackwell", "form": "SXM", "mem": 180, "memRaw": 192, "bw": 8000, "fp16": 2250, "fp8": 4500, "fp4": 9000, "fp32": 1100, "tdp": 1000, "fp8native": true, "price": [30000, 50000], "note": "Planned at 180 GB usable HBM3e (192 GB raw).", "chassis": {"u": 10, "gpus": 8, "kw": 14.3, "kg": 142, "cooling": "air", "nic": 400}, "src": "Vendor datasheet (specs); third-party price guides (indicative prices)", "chassisSrc": "NVIDIA DGX B200 user guide (10U, 14.3 kW, 142 kg)", "checked": "2026-12"},
    {"id": "b300", "name": "NVIDIA B300", "vendor": "NVIDIA", "arch": "Blackwell Ultra", "family": "blackwell-ultra", "form": "SXM", "mem": 268, "memRaw": 288, "bw": 8000, "fp16": 2250, "fp8": 4500, "fp4": 15000, "fp32": 1100, "tdp": 1400, "fp8native": true, "price": [40000, 80000], "note": "Planned at 268 GB usable HBM3e (288 GB raw). 1,400 W TDP. Liquid cooling is effectively required. FP4 dense is 15 PFLOPS per NVIDIA (≈13.5 PFLOPS in some independent tables).", "chassis": {"u": 10, "gpus": 8, "kw": 14.5, "kg": 145, "cooling": "liquid", "nic": 800}, "src": "Vendor datasheet (specs); third-party price guides (indicative prices)", "chassisSrc": "NVIDIA DGX B300 datasheet (14.5 kW); U/kg approximate", "checked": "2026-12"},
    {"id": "gb200", "name": "NVIDIA GB200 (NVL72)", "vendor": "NVIDIA", "arch": "Blackwell", "family": "blackwell", "form": "NVL72", "mem": 186, "memRaw": 192, "bw": 8000, "fp16": 2500, "fp8": 5000, "fp4": 10000, "fp32": 1250, "tdp": 1200, "fp8native": true, "price": [45000, 70000], "note": "Rack-scale: 72 GPUs + 36 Grace CPUs in one NVLink domain (~120 kW per rack). The price range is per GPU and includes a share of the rack. Set GPUs per server to 72 to model whole racks.", "chassis": {"u": 48, "gpus": 72, "kw": 120, "kg": 1360, "cooling": "liquid", "nic": 400}, "src": "Vendor datasheet (specs); third-party price guides (indicative prices)", "chassisSrc": "Rack-scale NVL72 system (approximate rack power/weight)", "checked": "2026-12"},
    {"id": "gb300", "name": "NVIDIA GB300 (NVL72)", "vendor": "NVIDIA", "arch": "Blackwell Ultra", "family": "blackwell-ultra", "form": "NVL72", "mem": 278, "memRaw": 288, "bw": 8000, "fp16": 2500, "fp8": 5000, "fp4": 15000, "fp32": 1250, "tdp": 1400, "fp8native": true, "price": [42000, 90000], "note": "Rack-scale NVL72 (≈20 TB HBM per rack). The per-GPU price includes a rack share (whole racks reported at roughly $3M–$6.5M). Set GPUs per server to 72 to model whole racks.", "chassis": {"u": 48, "gpus": 72, "kw": 135, "kg": 1400, "cooling": "liquid", "nic": 800}, "src": "Vendor datasheet (specs); third-party price guides (indicative prices)", "chassisSrc": "Rack-scale NVL72 system (approximate rack power/weight)", "checked": "2026-12"},
    {"id": "rubin", "name": "NVIDIA Rubin (VR NVL72)", "vendor": "NVIDIA", "arch": "Rubin", "family": "rubin", "form": "NVL72", "mem": 288, "bw": 19200, "fp16": 8750, "fp8": 17500, "fp4": 35000, "fp32": 2000, "tdp": 2300, "fp8native": true, "prelim": true, "price": [60000, 100000], "note": "PRELIMINARY. 288 GB HBM4. Bandwidth revised by NVIDIA to 19.2 TB/s (from 22) on the NVL72 spec page. FP4 dense = 35 PFLOPS (training figure; 50 PFLOPS inference uses sparsity); FP8 dense 17.5 PFLOPS. Up to 2.3 kW per GPU (vendor HGX Rubin guides; was estimated at 1.8 kW). FP16/FP32 figures, rack power and the price are estimates.", "chassis": {"u": 48, "gpus": 72, "kw": 190, "kg": 1500, "cooling": "liquid", "nic": 1600}, "src": "Preliminary – NVIDIA Vera Rubin NVL72 spec page; Lenovo HGX Rubin NVL8 product guide (2.3 kW); several figures estimated", "chassisSrc": "Rack-scale NVL72 system (approximate rack power/weight)", "checked": "2026-12"},
    {"id": "rubin-hgx", "name": "NVIDIA Rubin (HGX NVL8)", "vendor": "NVIDIA", "arch": "Rubin", "family": "rubin", "form": "SXM", "mem": 288, "bw": 19200, "fp16": 8750, "fp8": 17500, "fp4": 35000, "fp32": 2000, "tdp": 2300, "fp8native": true, "prelim": true, "price": [45000, 80000], "note": "PRELIMINARY. 8-GPU HGX baseboard, direct liquid cooled, up to 2.3 kW per GPU. Bandwidth: NVIDIA pages disagree (22 TB/s per GPU on the HGX page, 19.2 TB/s on the NVL72 page); 19.2 used. FP16/FP32 figures and the price range are estimates (no public pricing).", "chassis": {"u": 2, "gpus": 8, "kw": 24, "kg": 66, "cooling": "liquid", "nic": 1600}, "src": "Preliminary – NVIDIA HGX page; Lenovo HGX Rubin NVL8 product guide; several figures estimated", "chassisSrc": "Lenovo HGX Rubin NVL8 product guide (2U DLC node, 24 kW, 66 kg)", "checked": "2026-12"},
    {"id": "mi300x", "name": "AMD Instinct MI300X", "vendor": "AMD", "arch": "CDNA 3", "family": "cdna3", "form": "OAM", "mem": 192, "bw": 5300, "fp16": 1307, "fp8": 2615, "fp4": 0, "fp32": 654, "tdp": 750, "fp8native": true, "price": [10000, 20000], "note": "ROCm software stack: check vLLM/SGLang support for your model.", "chassis": {"u": 8, "gpus": 8, "kw": 9.5, "kg": 120, "cooling": "air", "nic": 400}, "src": "Vendor datasheet (specs); third-party price guides (indicative prices)", "chassisSrc": "Typical vendor platform (approximate)", "checked": "2026-12"},
    {"id": "mi325x", "name": "AMD Instinct MI325X", "vendor": "AMD", "arch": "CDNA 3", "family": "cdna3", "form": "OAM", "mem": 256, "bw": 6000, "fp16": 1307, "fp8": 2615, "fp4": 0, "fp32": 654, "tdp": 1000, "fp8native": true, "price": [15000, 25000], "note": "ROCm software stack: check vLLM/SGLang support for your model.", "chassis": {"u": 8, "gpus": 8, "kw": 12.0, "kg": 125, "cooling": "air", "nic": 400}, "src": "Vendor datasheet (specs); third-party price guides (indicative prices)", "chassisSrc": "Typical vendor platform (approximate)", "checked": "2026-12"},
    {"id": "mi350p", "name": "AMD Instinct MI350P", "vendor": "AMD", "arch": "CDNA 4", "family": "cdna4", "form": "PCIe", "mem": 144, "bw": 4000, "fp16": 1150, "fp8": 2300, "fp4": 4600, "fp32": 72, "tdp": 600, "fp8native": true, "price": [20000, 35000], "note": "PCIe card (dual slot, passive, 600 W; 450 W configurable). Native MXFP4/FP6. No TF32: FP32 is 72 TFLOPS. Price range is an estimate (AMD quotes only a whole-server figure).", "chassis": {"u": 4, "gpus": 8, "kw": 7.0, "kg": 60, "cooling": "air", "nic": 400}, "src": "https://www.amd.com/en/products/accelerators/instinct/mi350/mi350p.html (specs); price estimated", "chassisSrc": "Typical vendor platform (approximate)", "checked": "2026-12"},
    {"id": "mi355x", "name": "AMD Instinct MI355X", "vendor": "AMD", "arch": "CDNA 4", "family": "cdna4", "form": "OAM", "mem": 288, "bw": 8000, "fp16": 2516, "fp8": 5033, "fp4": 10066, "fp32": 157, "tdp": 1400, "fp8native": true, "price": [25000, 40000], "note": "1,400 W, liquid cooled (MI350X is the 1,000 W air-cooled variant). Native MXFP4/FP6. No TF32: FP32 matrix is 157 TFLOPS.", "chassis": {"u": 5, "gpus": 8, "kw": 14.0, "kg": 110, "cooling": "liquid", "nic": 400}, "src": "Vendor datasheet (specs); third-party price guides (indicative prices)", "chassisSrc": "Typical vendor platform (approximate)", "checked": "2026-12"}
  ],
  "benchmarks": [
    {"id": "mlperf51-gb300-l2-70b", "model": "llama2-70b", "gpu": "gb300", "prec": "FP4", "scenario": "Offline", "isl": 300, "osl": 295, "measured": 12934, "source": "MLPerf Inference v5.1 Closed (NVIDIA per-accelerator record, Llama 2 70B 99.9%)", "url": "https://developer.nvidia.com/blog/nvidia-blackwell-ultra-sets-new-inference-records-in-mlperf-debut", "date": "2025-09"},
    {"id": "mlperf60-gb300-l31-405b", "model": "llama31-405b", "gpu": "gb300", "prec": "FP4", "scenario": "Offline", "isl": 9400, "osl": 680, "measured": 271, "source": "MLPerf Inference v6.0 Closed (GB300 NVL72, Llama 3.1 405B)", "url": "https://www.storagereview.com/news/nvidia-sets-mlperf-inference-v6-0-records-with-blackwell-ultra-platform", "date": "2026-04"},
    {"id": "mlperf60-mi355x-l2-70b", "model": "llama2-70b", "gpu": "mi355x", "prec": "FP4", "scenario": "Offline", "isl": 300, "osl": 295, "measured": 12935, "source": "MLPerf Inference v6.0 (AMD, 8× MI355X node: 103,480 tokens/s)", "url": "https://rocm.blogs.amd.com/artificial-intelligence/mlperf-inf_v6.0-repro/README.html", "date": "2026-04"},
    {"id": "mlperf50-b200-l2-70b", "model": "llama2-70b", "gpu": "b200", "prec": "FP4", "scenario": "Offline", "isl": 300, "osl": 295, "measured": 12305, "source": "MLPerf Inference v5.0 (8× B200 server: 98,443 tokens/s)", "url": "https://spectrum.ieee.org/ai-inference-2671645129", "date": "2025-04", "note": "Scenario as reported by IEEE Spectrum."},
    {"id": "mlperf50-gb200-l2-70b", "model": "llama2-70b", "gpu": "gb200", "prec": "FP4", "scenario": "Offline", "isl": 300, "osl": 295, "measured": 12072, "source": "NVIDIA unverified result (GB200 NVL72 rack: 869,200 tokens/s)", "url": "https://spectrum.ieee.org/ai-inference-2671645129", "date": "2025-04", "note": "Unverified by MLCommons."},
    {"id": "mlperf51-h200-l2-70b", "model": "llama2-70b", "gpu": "h200", "prec": "FP8", "scenario": "Offline", "isl": 300, "osl": 295, "measured": 3923, "source": "MLPerf Inference v5.1 (8× H200: 31,383 tokens/s)", "url": "https://wccftech.com/mlperf-v5-1-ai-inference-benchmark-showdown-nvidia-blackwell-ultra-gb300-amd-instinct-mi355x/", "date": "2025-09"},
    {"id": "mlperf51-mi300x-l2-70b", "model": "llama2-70b", "gpu": "mi300x", "prec": "FP8", "scenario": "Offline", "isl": 300, "osl": 295, "measured": 1699, "source": "MLPerf Inference v5.1 (16× MI300X: 27,185 tokens/s)", "url": "https://wccftech.com/mlperf-v5-1-ai-inference-benchmark-showdown-nvidia-blackwell-ultra-gb300-amd-instinct-mi355x/", "date": "2025-09"},
    {"id": "mlperf41-l40s-l2-70b", "model": "llama2-70b", "gpu": "l40s", "prec": "FP8", "scenario": "Offline", "isl": 300, "osl": 295, "measured": 429, "source": "MLPerf Inference v4.1 (Red Hat, 4× L40S with vLLM: 1,718 tokens/s)", "url": "https://www.redhat.com/en/blog/achieve-better-large-language-model-inference-fewer-gpus", "date": "2024-08"},
    {"id": "mlperf61-gb300-l2-70b", "model": "llama2-70b", "gpu": "gb300", "prec": "FP4", "scenario": "Offline", "isl": 300, "osl": 295, "measured": 15779, "source": "MLPerf Inference v6.1 Closed (CoreWeave GB300 NVL72 rack: 1,136,100 tokens/s ÷ 72)", "url": "https://www.coreweave.com/blog/coreweave-leads-cloud-providers-in-mlperf-r-inference-v6-1-performance-with-nvidia-blackwell-ultra", "date": "2026-09"},
    {"id": "mlperf61-mi355x-l2-70b", "model": "llama2-70b", "gpu": "mi355x", "prec": "FP4", "scenario": "Offline", "isl": 300, "osl": 295, "measured": 13315, "source": "MLPerf Inference v6.1 Closed (AMD, 8× MI355X: 106,517 tokens/s)", "url": "https://rocm.blogs.amd.com/artificial-intelligence/mlperf-inf-v6.1/README.html", "date": "2026-09"},
    {"id": "mlperf61-mi350p-l2-70b", "model": "llama2-70b", "gpu": "mi350p", "prec": "FP4", "scenario": "Offline", "isl": 300, "osl": 295, "measured": 5286, "source": "MLPerf Inference v6.1 Closed (AMD, 8× MI350P: 42,286 tokens/s)", "url": "https://rocm.blogs.amd.com/artificial-intelligence/mlperf-inf-v6.1/README.html", "date": "2026-09", "note": "Precision not stated per score; AMD says the run is dominated by MXFP4 GEMMs."}
  ]
};
