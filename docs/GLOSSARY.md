# Glossary

Plain-English explanations of the technical terms used in Pangolin GPU Planner.
This file is generated from `js/glossary.js` (the same text the app shows in its "explain this" tips):
`python scripts/data_tool.py glossary-md`.

**Active parameters** – The part of an MoE model actually used for each token. It sets compute cost; total parameters set memory.

**Benchmark calibration** – Adjusting the planner's compute efficiency for each GPU so its predictions match published benchmark results (MLPerf), instead of relying on datasheet peaks.

**Concurrent users** – How many people (or requests) are being answered at the same moment. This is what drives memory and GPU count, not the total number of users of the service.

**Decode** – The second phase: the model writes the answer one token at a time. It is usually limited by memory bandwidth, not compute.

**Direct liquid cooling** – Coolant piped to cold plates on the GPUs. Required for the hottest GPUs (≈1,000 W+ each) and NVL72 racks.

**Front-end network** – The ordinary data-centre network carrying user requests, storage and model downloads to the servers.

**GPU fabric (scale-out network)** – A dedicated high-speed network linking GPUs in different servers, with one network card per GPU. Inference only needs it when a model copy spans servers.

**HBM / memory bandwidth** – The GPU's fast on-package memory and how quickly it can be read. Bandwidth mostly decides how fast each user's tokens are generated.

**Host (CPU) RAM** – The server's ordinary memory, used to load models and buffer data. Rule of thumb: 1–2× the GPU memory in the server.

**InfiniBand vs Ethernet** – Two network technologies for GPU fabrics. InfiniBand is the traditional low-latency choice; RoCE Ethernet is increasingly common. Counts are similar for planning.

**KV cache** – Per-user working memory the model keeps for every token of the conversation so it does not recompute it. It grows with context length and number of concurrent users, and is often what fills GPU memory.

**Leaf / spine** – A two-layer network: servers plug into 'leaf' switches, and leaves connect to every 'spine' switch, so any two servers are at most two switch hops apart.

**Management network** – A low-speed network for remote administration of servers (BMC/IPMI), separate from user traffic.

**Mixture of Experts (MoE)** – A model split into many 'experts' where each token only uses a few. All experts must sit in memory, but each token costs only the active parameters in compute.

**MLPerf Inference** – An industry benchmark suite run by MLCommons. Vendors submit audited throughput results on standard models such as Llama 2 70B.

**Model copy (replica)** – One complete, independently serving instance of the model, possibly spread over several GPUs. More copies = more users served.

**Non-blocking (1:1)** – As much bandwidth going up to the spines as coming down from servers, so every GPU can talk at full speed at once.

**NVL72 rack** – A rack-scale system (GB200/GB300/Rubin) where 72 GPUs act as one NVLink domain. The whole rack is effectively one big server, usually liquid-cooled.

**NVLink domain** – GPUs joined by NVIDIA's very fast GPU-to-GPU links: the 8 GPUs inside a server, or all 72 GPUs in an NVL72 rack. Traffic inside it never touches the network.

**Oversubscription** – Less uplink than downlink bandwidth (e.g. 2:1). Cheaper, fine when not all GPUs talk across servers at once.

**PDU (power distribution unit)** – The power strips inside a rack. Usually two (A and B feeds) so a single power failure does not stop the servers.

**Peak load factor** – A multiplier on concurrent users to cover busy hours or launches.

**Per-token latency** – Time between successive output tokens, the inverse of tokens per second (20 tokens/s = 50 ms per token).

**Planning drawing** – A diagram for early discussion, not an engineering or construction drawing. Facility and network engineers must design the final layout.

**Precision (FP16 / FP8 / FP4)** – How many bits store each number. Fewer bits = less memory and faster maths, with some accuracy risk at 4-bit. FP16/BF16 is the safe default; FP8 is standard on modern GPUs.

**Prefill** – The first phase of answering: the model reads the whole prompt in one pass. It is compute-heavy and sets the time to first token.

**PUE** – Power usage effectiveness: total facility power ÷ IT power. 1.3 means 30% extra for cooling and losses.

**Quantisation** – Converting a model to a lower precision (e.g. FP16 → FP8 or 4-bit) to save memory and speed it up.

**Rack power density** – kW per rack. Air cooling typically handles up to ~25 kW, rear-door heat exchangers ~50 kW, and direct liquid cooling 100+ kW.

**Rack unit (U)** – Standard height slot in a rack: 1U = 1.75 in (44.45 mm). Typical racks are 42U or 48U; GPU servers take 4–10U.

**Rail-optimised** – GPU 1 of every server connects to the same leaf switch ('rail 1'), GPU 2 to rail 2, and so on. Traffic between matching GPUs crosses only one switch.

**Rear-door heat exchanger** – A water-cooled radiator door on the back of a rack that removes more heat than air alone, without plumbing to each server.

**Recurrent state** – Fixed-size per-user memory used by linear-attention layers (e.g. Kimi K3, Qwen 3.8) instead of a growing KV cache.

**Redundancy (N+1, 2N)** – Spare capacity so a failure does not reduce service. N+1 = one spare server's worth; 2N = everything duplicated.

**Tensor parallel** – Splitting one copy of a model across several GPUs that work on every token together. Needed when the model is too big for one GPU.

**TFLOPS** – Trillions of maths operations per second: the GPU's raw compute. 'Dense' figures exclude sparsity tricks and are the realistic ones.

**Time to first token (TTFT)** – How long a user waits before the first word of the answer appears. Mostly the time to read the prompt (prefill), plus queueing when the GPUs are busy.

**Token** – The unit an LLM reads and writes, roughly ¾ of an English word. Input tokens are the prompt; output tokens are the generated answer.

**Tokens per second (per user)** – How fast each user sees text appear. About 10–20 tokens/s matches reading speed; coding and agent tools like 50+.

**Total cost of ownership (TCO)** – Hardware plus electricity plus support over the ownership period. Rough ranges only in this tool.

**Transceiver (optic)** – The plug-in module at each end of a fibre cable that converts electrical signals to light. Two per optical link.

