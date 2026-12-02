/* Pangolin GPU Planner – glossary for the in-app "explain this" tips.
 * Shared by the app and docs: regenerate docs/GLOSSARY.md with `python scripts/data_tool.py glossary-md`.
 * Everything after 'window.PLANNER_GLOSSARY =' up to the final ';' must stay STRICT JSON. */
window.PLANNER_GLOSSARY = {
 "concurrent-users": {
  "term": "Concurrent users",
  "text": "How many people (or requests) are being answered at the same moment. This is what drives memory and GPU count, not the total number of users of the service."
 },
 "tokens": {
  "term": "Token",
  "text": "The unit an LLM reads and writes, roughly ¾ of an English word. Input tokens are the prompt; output tokens are the generated answer."
 },
 "tokens-per-second": {
  "term": "Tokens per second (per user)",
  "text": "How fast each user sees text appear. About 10–20 tokens/s matches reading speed; coding and agent tools like 50+."
 },
 "per-token-latency": {
  "term": "Per-token latency",
  "text": "Time between successive output tokens, the inverse of tokens per second (20 tokens/s = 50 ms per token)."
 },
 "ttft": {
  "term": "Time to first token (TTFT)",
  "text": "How long a user waits before the first word of the answer appears. Mostly the time to read the prompt (prefill), plus queueing when the GPUs are busy."
 },
 "prefill": {
  "term": "Prefill",
  "text": "The first phase of answering: the model reads the whole prompt in one pass. It is compute-heavy and sets the time to first token."
 },
 "decode": {
  "term": "Decode",
  "text": "The second phase: the model writes the answer one token at a time. It is usually limited by memory bandwidth, not compute."
 },
 "kv-cache": {
  "term": "KV cache",
  "text": "Per-user working memory the model keeps for every token of the conversation so it does not recompute it. It grows with context length and number of concurrent users, and is often what fills GPU memory."
 },
 "recurrent-state": {
  "term": "Recurrent state",
  "text": "Fixed-size per-user memory used by linear-attention layers (e.g. Kimi K3, Qwen 3.8) instead of a growing KV cache."
 },
 "moe": {
  "term": "Mixture of Experts (MoE)",
  "text": "A model split into many 'experts' where each token only uses a few. All experts must sit in memory, but each token costs only the active parameters in compute."
 },
 "active-params": {
  "term": "Active parameters",
  "text": "The part of an MoE model actually used for each token. It sets compute cost; total parameters set memory."
 },
 "precision": {
  "term": "Precision (FP16 / FP8 / FP4)",
  "text": "How many bits store each number. Fewer bits = less memory and faster maths, with some accuracy risk at 4-bit. FP16/BF16 is the safe default; FP8 is standard on modern GPUs."
 },
 "quantisation": {
  "term": "Quantisation",
  "text": "Converting a model to a lower precision (e.g. FP16 → FP8 or 4-bit) to save memory and speed it up."
 },
 "tensor-parallel": {
  "term": "Tensor parallel",
  "text": "Splitting one copy of a model across several GPUs that work on every token together. Needed when the model is too big for one GPU."
 },
 "model-copy": {
  "term": "Model copy (replica)",
  "text": "One complete, independently serving instance of the model, possibly spread over several GPUs. More copies = more users served."
 },
 "hbm": {
  "term": "HBM / memory bandwidth",
  "text": "The GPU's fast on-package memory and how quickly it can be read. Bandwidth mostly decides how fast each user's tokens are generated."
 },
 "tflops": {
  "term": "TFLOPS",
  "text": "Trillions of maths operations per second: the GPU's raw compute. 'Dense' figures exclude sparsity tricks and are the realistic ones."
 },
 "calibration": {
  "term": "Benchmark calibration",
  "text": "Adjusting the planner's compute efficiency for each GPU so its predictions match published benchmark results (MLPerf), instead of relying on datasheet peaks."
 },
 "mlperf": {
  "term": "MLPerf Inference",
  "text": "An industry benchmark suite run by MLCommons. Vendors submit audited throughput results on standard models such as Llama 2 70B."
 },
 "nvlink": {
  "term": "NVLink domain",
  "text": "GPUs joined by NVIDIA's very fast GPU-to-GPU links: the 8 GPUs inside a server, or all 72 GPUs in an NVL72 rack. Traffic inside it never touches the network."
 },
 "nvl72": {
  "term": "NVL72 rack",
  "text": "A rack-scale system (GB200/GB300/Rubin) where 72 GPUs act as one NVLink domain. The whole rack is effectively one big server, usually liquid-cooled."
 },
 "gpu-fabric": {
  "term": "GPU fabric (scale-out network)",
  "text": "A dedicated high-speed network linking GPUs in different servers, with one network card per GPU. Inference only needs it when a model copy spans servers."
 },
 "leaf-spine": {
  "term": "Leaf / spine",
  "text": "A two-layer network: servers plug into 'leaf' switches, and leaves connect to every 'spine' switch, so any two servers are at most two switch hops apart."
 },
 "rail-optimised": {
  "term": "Rail-optimised",
  "text": "GPU 1 of every server connects to the same leaf switch ('rail 1'), GPU 2 to rail 2, and so on. Traffic between matching GPUs crosses only one switch."
 },
 "non-blocking": {
  "term": "Non-blocking (1:1)",
  "text": "As much bandwidth going up to the spines as coming down from servers, so every GPU can talk at full speed at once."
 },
 "oversubscription": {
  "term": "Oversubscription",
  "text": "Less uplink than downlink bandwidth (e.g. 2:1). Cheaper, fine when not all GPUs talk across servers at once."
 },
 "infiniband": {
  "term": "InfiniBand vs Ethernet",
  "text": "Two network technologies for GPU fabrics. InfiniBand is the traditional low-latency choice; RoCE Ethernet is increasingly common. Counts are similar for planning."
 },
 "front-end": {
  "term": "Front-end network",
  "text": "The ordinary data-centre network carrying user requests, storage and model downloads to the servers."
 },
 "management": {
  "term": "Management network",
  "text": "A low-speed network for remote administration of servers (BMC/IPMI), separate from user traffic."
 },
 "transceiver": {
  "term": "Transceiver (optic)",
  "text": "The plug-in module at each end of a fibre cable that converts electrical signals to light. Two per optical link."
 },
 "rack-unit": {
  "term": "Rack unit (U)",
  "text": "Standard height slot in a rack: 1U = 1.75 in (44.45 mm). Typical racks are 42U or 48U; GPU servers take 4–10U."
 },
 "pdu": {
  "term": "PDU (power distribution unit)",
  "text": "The power strips inside a rack. Usually two (A and B feeds) so a single power failure does not stop the servers."
 },
 "rack-power": {
  "term": "Rack power density",
  "text": "kW per rack. Air cooling typically handles up to ~25 kW, rear-door heat exchangers ~50 kW, and direct liquid cooling 100+ kW."
 },
 "liquid-cooling": {
  "term": "Direct liquid cooling",
  "text": "Coolant piped to cold plates on the GPUs. Required for the hottest GPUs (≈1,000 W+ each) and NVL72 racks."
 },
 "rdhx": {
  "term": "Rear-door heat exchanger",
  "text": "A water-cooled radiator door on the back of a rack that removes more heat than air alone, without plumbing to each server."
 },
 "pue": {
  "term": "PUE",
  "text": "Power usage effectiveness: total facility power ÷ IT power. 1.3 means 30% extra for cooling and losses."
 },
 "redundancy": {
  "term": "Redundancy (N+1, 2N)",
  "text": "Spare capacity so a failure does not reduce service. N+1 = one spare server's worth; 2N = everything duplicated."
 },
 "peak-factor": {
  "term": "Peak load factor",
  "text": "A multiplier on concurrent users to cover busy hours or launches."
 },
 "host-ram": {
  "term": "Host (CPU) RAM",
  "text": "The server's ordinary memory, used to load models and buffer data. Rule of thumb: 1–2× the GPU memory in the server."
 },
 "tco": {
  "term": "Total cost of ownership (TCO)",
  "text": "Hardware plus electricity plus support over the ownership period. Rough ranges only in this tool."
 },
 "planning-drawing": {
  "term": "Planning drawing",
  "text": "A diagram for early discussion, not an engineering or construction drawing. Facility and network engineers must design the final layout."
 }
};
