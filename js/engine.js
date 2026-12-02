/* Pangolin GPU Planner – estimation engine (no DOM; runs in the browser and in Node).
 * Reads window.PLANNER_DATA (js/data.js). The Python port in python/pangolin_planner.py mirrors every
 * function here line for line – keep them in step (tests/test_parity.py checks they agree).
 *
 * Main entry points:  computeAll(inp)  ·  estimate(model, gpu, inp)  ·  calibrationFactors()  ·  offlineTps(...)
 */
(function (root) {
  "use strict";
  const PD = root.PLANNER_DATA;
  const C = PD.constants, BPP = PD.bytesPerParam, KVB = PD.kvBytes;
  const MAX_PER_SERVER = PD.maxGpusPerServer, SERVER_BASE = PD.serverBaseCostPer8;
  const FAC = PD.facility, NET = PD.network, CAL = PD.calibration;

  const DEFAULT_INFRA = { rackU: FAC.defaultRackU, cooling: "auto", capKW: 0, racksPerRow: FAC.racksPerRow,
    fabric: "auto", oversub: 1, linkGbps: 0, fabricType: "ib",
    comps: { frontend: true, mgmt: true, optics: true, pdu: true, blanking: true } };

  const ramStep = gb => PD.ramSteps.find(x => x >= gb) || Math.ceil(gb / 4096) * 4096;
  function nextPow2(n) { let p = 1; while (p < n) p *= 2; return p; }
  function tflopsFor(g, p) { return p === "FP32" ? g.fp32 : p === "FP8" ? g.fp8 : p === "FP4" ? (g.fp4 || (g.fp8native ? g.fp8 : g.fp16)) : g.fp16; }
  function infraOf(inp) {
    const i = inp.infra || {};
    return { ...DEFAULT_INFRA, ...i, comps: { ...DEFAULT_INFRA.comps, ...(i.comps || {}) } };
  }

  function modelFrom(i) {
    const base = PD.models.find(x => x.id === i.model); const m = { ...base };
    const o = i.ov || {};
    if (o.total > 0) m.total = o.total; if (o.active > 0) m.active = Math.min(o.active, m.total);
    if (o.kv >= 0) m.kv = o.kv; if (o.state >= 0) m.state = o.state;
    m.edited = ["total", "active", "kv"].some(k => o[k] > 0 && Math.abs(o[k] - base[k]) > 1e-9) || (o.state >= 0 && Math.abs(o.state - (base.state || 0)) > 1e-9);
    return m;
  }

  /* ------------------------------------------------------------------ calibration */
  // Theoretical max output tokens/s per GPU for an offline (max-throughput) run. No calibration applied.
  function offlineTps(m, g, prec, isl, osl) {
    const usable = g.mem * CAL.offlineUtil;
    const W = m.total * BPP[prec];
    const kvu = m.kv * 1024 * (KVB[prec] / 2) * (isl + osl) / 1e9 + (m.state || 0) / 1000;
    const F = tflopsFor(g, prec) * 1e12;
    const cPerTok = 2 * m.active * 1e9 * (1 / C.mfuDecode + (osl > 0 ? isl / osl : 0) / C.mfuPrefill);
    const rep0 = W * 1.1 > usable ? nextPow2(Math.ceil(W * 1.1 / usable)) : 1;
    const frac = m.active / m.total;
    let best = 0;
    for (const rp of [rep0, rep0 * 2, rep0 * 4]) {
      if (rp > 8 && g.form !== "NVL72") continue;
      const bmax = (rp * usable - W * 1.1) / (kvu * 1.1);
      if (bmax < 1) continue;
      const wRead = W * (1 - Math.pow(1 - frac, bmax));
      const tBw = bmax * rp * g.bw * C.bwEff / (wRead + kvu * bmax);
      const tC = rp * F / cPerTok;
      const t = Math.min(tBw, tC) / rp;
      if (t > best) best = t;
    }
    return best;
  }
  let CAL_CACHE = null;
  function calibrationFactors() {
    if (CAL_CACHE) return CAL_CACHE;
    const [lo, hi] = CAL.clamp;
    const per = {}, rows = [];
    for (const b of PD.benchmarks) {
      const m = PD.models.find(x => x.id === b.model), g = PD.gpus.find(x => x.id === b.gpu);
      if (!m || !g) continue;
      const modelled = offlineTps(m, g, b.prec, b.isl, b.osl);
      if (!(modelled > 0)) continue;
      const ratio = b.measured / modelled;
      rows.push({ ...b, modelled, ratio });
      (per[g.id] = per[g.id] || []).push(ratio);
    }
    const measured = {};
    for (const id in per) {
      const r = per[id];
      const gm = Math.exp(r.reduce((a, x) => a + Math.log(x), 0) / r.length);
      measured[id] = Math.min(hi, Math.max(lo, gm));
    }
    const vals = Object.values(measured).sort((a, b) => a - b);
    const median = vals.length ? (vals.length % 2 ? vals[(vals.length - 1) / 2] : (vals[vals.length / 2 - 1] + vals[vals.length / 2]) / 2) : 1;
    const factors = {};
    for (const g of PD.gpus) {
      if (measured[g.id] !== undefined) factors[g.id] = { factor: measured[g.id], basis: "measured", ref: g.id, n: per[g.id].length };
      else {
        const ref = (CAL.familyReference || {})[g.family];
        if (ref && measured[ref] !== undefined) factors[g.id] = { factor: measured[ref], basis: "family", ref, n: 0 };
        else factors[g.id] = { factor: median, basis: "default", ref: null, n: 0 };
      }
    }
    CAL_CACHE = { factors, rows, median };
    return CAL_CACHE;
  }
  function resetCalibration() { CAL_CACHE = null; }

  /* ------------------------------------------------------------------ estimate */
  function estimate(m, g, inp0) {
    const maxPS = MAX_PER_SERVER[g.form] || 8;
    const inp = { ...inp0, gps: Math.max(1, Math.min(inp0.gps || 1, maxPS)) };
    const users = Math.ceil(inp.users * (inp.peak || 1));
    const tps = inp.tps || 0;
    const bpp = BPP[inp.prec], tflops = tflopsFor(g, inp.prec);
    const cf = inp.calib === false ? 1 : calibrationFactors().factors[g.id].factor;
    const F = tflops * 1e12 * cf;                                   // effective (calibrated) FLOP/s per GPU
    const usable = g.mem * inp.util / 100;
    const weightsGB = m.total * bpp, activeGB = m.active * bpp;
    const kvTokB = m.kv * 1024 * (KVB[inp.prec] / 2);
    const ctx = inp.isl + inp.osl;
    const stateGB = (m.state || 0) / 1000;
    const kvUserGB = kvTokB * ctx / 1e9 + stateGB;
    const kvTotalGB = kvUserGB * users;
    const pre = inp.osl > 0 ? inp.isl / inp.osl : 0;                // prompt tokens processed per output token
    const cPerTok = 2 * m.active * 1e9 * (1 / C.mfuDecode + pre / C.mfuPrefill);
    const ttftT = (inp.ttft || 0) / 1000;
    const ttftBase = r => inp.isl > 0 ? 2 * m.active * 1e9 * inp.isl / (r * F * C.mfuPrefill) : 0;
    const res = { g, gps: inp.gps, gpsCapped: inp.gps < (inp0.gps || 1), users, tflops, calFactor: cf, usable, weightsGB, activeGB,
      kvTokB, stateGB, kvUserGB, kvTotalGB, ctx, ttftTarget: inp.ttft || 0, infeasible: false };
    if (usable <= 0) return markInfeasible(res, "Memory utilisation is 0%");

    const ovh = 1 + C.overhead;
    let rep = nextPow2(Math.ceil((weightsGB * ovh + kvUserGB * ovh) / usable));
    const speedAt1 = r => Math.min(r * g.bw * C.bwEff / (activeGB + kvUserGB), r * F / cPerTok);
    while (((tps > 0 && speedAt1(rep) < tps) || (ttftT > 0 && ttftBase(rep) > ttftT)) && rep < 64) rep *= 2;
    if (rep > inp.gps && inp.gps > 0) rep = Math.ceil(rep / inp.gps) * inp.gps;
    res.rep = rep;
    if (tps > 0 && speedAt1(rep) < tps) { res.perUserTps = speedAt1(rep); return markInfeasible(res, `Cannot reach ${tps} tok/s per user`); }
    if (ttftT > 0 && ttftBase(rep) > ttftT) { res.ttft = ttftBase(rep); return markInfeasible(res, `Cannot reach ${inp.ttft} ms time to first token`); }

    const frac = m.active / m.total;
    const memNeedTotal = kvTotalGB * ovh;
    const compNeed = tps > 0 ? users * tps * cPerTok / F : 0;        // GPUs needed for compute
    function solve(rp) {
      const c = compNeed / rp;
      let R = Math.max(1, Math.floor(Math.min(memNeedTotal / (rp * usable), c ? c : Infinity) * 0.5)), limit = "Memory capacity";
      while (R <= users) {
        const b = users / R;
        let ok = true;
        if (rp * usable < weightsGB * ovh + kvUserGB * b * ovh) { limit = "Memory capacity"; ok = false; }
        else if (tps > 0) {
          const wRead = weightsGB * (1 - Math.pow(1 - frac, Math.max(1, b)));
          if (rp * g.bw * C.bwEff / (wRead + kvUserGB * b) < tps) { limit = "Memory bandwidth (token speed)"; ok = false; }
          else if (b * tps * cPerTok > rp * F) { limit = "Compute (TFLOPS)"; ok = false; }
        }
        if (ok && ttftT > 0) {
          const rho = tps > 0 ? b * tps * cPerTok / (rp * F) : 0;
          if (ttftBase(rp) / Math.max(0.05, 1 - rho) > ttftT) { limit = "Time to first token"; ok = false; }
        }
        if (ok) break;
        R = R < 64 ? R + 1 : Math.min(Math.ceil(R * 1.02), Math.max(R + 1, users));
      }
      R = Math.min(R, users);
      return { rep: rp, R, gpus: R * rp, limit: (R === 1 && limit === "Memory capacity") ? "Model weights (minimum footprint)" : limit };
    }
    let best = solve(rep);
    for (let k = 0, rp = rep; k < 4; k++) {
      rp = rp < inp.gps ? rp * 2 : rp + Math.max(inp.gps, 1);
      if (rp > inp.gps && rep <= inp.gps) break;
      const s = solve(rp); if (s.gpus < best.gpus) best = s;
    }
    res.rep = best.rep; res.replicas = best.R; res.baseGpus = best.gpus; res.limit = best.limit;
    const b = users / res.replicas;
    const wRead = weightsGB * (1 - Math.pow(1 - frac, Math.max(1, b)));
    const bwTps = res.rep * g.bw * C.bwEff / (wRead + kvUserGB * b);
    const compUser = (res.rep * F / cPerTok) / Math.max(1, b);
    res.perUserTps = Math.min(bwTps, compUser);
    res.aggTps = res.perUserTps * users;
    const rho = b * (tps > 0 ? tps : res.perUserTps) * cPerTok / (res.rep * F);
    res.ttftIdle = ttftBase(res.rep);
    res.ttft = res.ttftIdle / Math.max(0.05, 1 - Math.min(1, rho));
    res.memUsedGB = res.replicas * weightsGB * ovh + kvTotalGB * ovh;
    const per = Math.max(res.rep, inp.gps || 1);
    const roundRep = n => Math.ceil(n / res.rep) * res.rep;
    const spare = { none: 0, n1: roundRep(per), n2: roundRep(2 * per), p10: roundRep(Math.max(1, res.baseGpus * 0.10)),
      p20: roundRep(Math.max(1, res.baseGpus * 0.20)), "2n": res.baseGpus }[inp.redund || "none"] || 0;
    res.spareGpus = spare; res.gpus = res.baseGpus + spare;
    res.servers = inp.gps > 0 ? Math.ceil(res.gpus / inp.gps) : NaN;
    res.memAvailGB = res.gpus * usable;
    res.gpuKW = res.gpus * g.tdp / 1000;
    res.fitsServer = res.rep <= inp.gps;
    res.reqTflops = tps > 0 ? users * tps * 2 * m.active * 1e9 * (1 + pre) / 1e12 : 0;
    infra(res, m, inp);
    hostAndTotals(res, m, inp);
    return res;
  }
  function markInfeasible(res, why) {
    Object.assign(res, { infeasible: true, limit: why, gpus: Infinity, baseGpus: Infinity, spareGpus: 0, replicas: NaN, servers: Infinity,
      facKW: Infinity, gpuKW: Infinity, itKW: Infinity, aggTps: NaN, memUsedGB: NaN, memAvailGB: NaN, fitsServer: false,
      totalGpuMemRaw: NaN, totalTflops: NaN, hostRecGB: NaN, hostMinGB: NaN, infra: null });
    if (!isFinite(res.perUserTps)) res.perUserTps = NaN;
    if (!isFinite(res.ttft)) res.ttft = NaN;
    return res;
  }
  function hostAndTotals(res, m, inp) {
    const g = res.g, raw = g.memRaw || g.mem;
    const gpusPerSrv = Math.min(inp.gps || 1, res.gpus);
    res.gpuMemPerSrv = gpusPerSrv * raw;
    res.totalGpuMemRaw = res.gpus * raw; res.totalGpuMemUsable = res.gpus * res.usable;
    res.totalBW = res.gpus * g.bw / 1000;
    res.totalTflops = res.gpus * res.tflops;
    res.totalTflops16 = res.gpus * g.fp16; res.totalTflops8 = res.gpus * g.fp8; res.totalTflops4 = res.gpus * (g.fp4 || 0); res.totalTflops32 = res.gpus * g.fp32;
    res.computeUtil = res.reqTflops > 0 ? res.reqTflops / res.totalTflops : 0;
    if (g.form === "NVL72") { res.hostMinGB = res.hostRecGB = 240 * gpusPerSrv; res.hostIntegrated = true; }
    else {
      const cap = C.hostRamCapPer8 * Math.ceil(gpusPerSrv / 8);
      res.hostMinGB = Math.max(128, ramStep(res.gpuMemPerSrv * C.hostRamMin));
      res.hostRecGB = Math.max(256, res.hostMinGB, Math.min(cap, ramStep(res.gpuMemPerSrv * C.hostRamRec)));
    }
    res.hostTotalRecGB = res.hostRecGB * res.servers;
    res.cpuCores = Math.max(16, gpusPerSrv * C.coresPerGPU);
  }

  /* ------------------------------------------------------------------ facility & network */
  function infra(res, m, inp) {
    const g = res.g, ch = g.chassis, I = infraOf(inp), cp = I.comps;
    const nvl = g.form === "NVL72";
    const share = res.gps / ch.gpus;
    const rackU = nvl ? Math.max(48, I.rackU) : I.rackU;
    const serverU = nvl ? rackU : Math.max(1, Math.ceil(ch.u * share));
    const serverKW = ch.kw * share, serverKg = Math.max(15, ch.kg * share);
    const cooling = I.cooling === "auto" ? (ch.cooling === "liquid" ? "liquid" : "air") : I.cooling;
    const capKW = I.capKW > 0 ? I.capKW : FAC.coolingCapKW[cooling];
    const rackNetKW = (cp.frontend ? 2 * NET.torKW : 0) + (cp.mgmt ? NET.mgmtKW : 0);
    const reservedU = (cp.optics ? 1 : 0) + (cp.mgmt ? 1 : 0) + (cp.frontend ? 2 : 0);
    const warnings = [];
    let perRack, racks, rackKW, rackKg, limitBy, computeKW;
    if (nvl) {
      perRack = 1; racks = Math.ceil(res.gpus / ch.gpus);
      rackKW = ch.kw + rackNetKW; rackKg = ch.kg + (reservedU * FAC.deviceKg); limitBy = "rack-scale system";
      computeKW = ch.kw * res.gpus / ch.gpus;
      if (rackKW > capKW) warnings.push(`Each NVL72 rack draws about ${Math.round(rackKW)} kW, above the ${capKW} kW rack limit set for ${cooling} cooling.`);
    } else {
      const byU = Math.floor((rackU - reservedU) / serverU);
      const byKW = Math.floor((capKW - rackNetKW) / serverKW);
      perRack = Math.max(1, Math.min(byU, byKW));
      limitBy = byKW < byU ? "power" : "space";
      if (byKW < 1) warnings.push(`One ${g.name} server (~${serverKW.toFixed(1)} kW) exceeds the ${capKW} kW rack limit for ${cooling} cooling. Use rear-door or direct liquid cooling, or raise the limit.`);
      if (byU < 1) warnings.push(`A ${serverU}U server does not fit a ${rackU}U rack with the selected network gear.`);
      racks = Math.ceil(res.servers / perRack);
      rackKW = perRack * serverKW + rackNetKW;
      rackKg = FAC.rackEmptyKg + perRack * serverKg + reservedU * FAC.deviceKg;
      computeKW = res.servers * serverKW;
    }
    if (ch.cooling === "liquid" && cooling !== "liquid") warnings.push(`${g.name} systems normally need direct liquid cooling; ${cooling === "rdhx" ? "a rear-door heat exchanger" : "air cooling"} is unlikely to be enough.`);
    // ---- GPU fabric (scale-out). Needed when a model copy spans servers (or NVL72 racks).
    const domain = nvl ? ch.gpus : res.gps;
    const fabricNeeded = I.fabric === "always" || (I.fabric === "auto" && res.rep > domain);
    const link = I.linkGbps > 0 ? I.linkGbps : ch.nic;
    const fab = { needed: fabricNeeded, link, tiers: 0, leaves: 0, spines: 0, supers: 0, gpuLinks: 0, leafSpineLinks: 0, spineSuperLinks: 0, transceivers: 0, switches: 0, kw: 0, radix: 0, down: 0, up: 0 };
    if (fabricNeeded) {
      const swT = link >= 1600 ? NET.switchTbpsFast : NET.switchTbps;
      const Rx = Math.min(128, Math.floor(swT * 1000 / link));
      const o = I.oversub || 1;
      const down = Math.floor(Rx * o / (o + 1)), up = Rx - down;
      const E = res.gpus;
      fab.radix = Rx; fab.down = down; fab.up = up; fab.gpuLinks = E;
      if (E <= Rx) { fab.tiers = 1; fab.leaves = 1; }
      else if (E <= down * Rx) { fab.tiers = 2; fab.leaves = Math.ceil(E / down); fab.leafSpineLinks = fab.leaves * up; fab.spines = Math.ceil(fab.leafSpineLinks / Rx); }
      else {
        fab.tiers = 3; fab.leaves = Math.ceil(E / down); fab.leafSpineLinks = fab.leaves * up;
        fab.spines = Math.ceil(fab.leafSpineLinks / (Rx / 2)); fab.spineSuperLinks = fab.spines * (Rx / 2); fab.supers = Math.ceil(fab.spineSuperLinks / Rx);
      }
      fab.switches = fab.leaves + fab.spines + fab.supers;
      fab.transceivers = cp.optics ? 2 * (fab.gpuLinks + fab.leafSpineLinks + fab.spineSuperLinks) : 0;
      fab.kw = fab.switches * NET.switchKW;
    }
    const netRacks = fab.switches > 0 ? Math.ceil(fab.switches * NET.switchU / Math.max(1, I.rackU - 4)) : 0;
    // ---- front-end & management
    const hosts = nvl ? racks * (ch.gpus / 4) : res.servers;
    const fe = { tors: 0, spines: 0, gbps: NET.frontEndGbps[g.family] || 200, serverLinks: 0, uplinks: 0, transceivers: 0, kw: 0 };
    if (cp.frontend) {
      fe.tors = 2 * racks; fe.spines = racks > 1 ? Math.max(2, Math.ceil(fe.tors * 8 / 64)) : 0;
      fe.serverLinks = hosts * NET.frontEndPortsPerServer; fe.uplinks = fe.spines > 0 ? fe.tors * 8 : 0;
      fe.transceivers = cp.optics ? 2 * fe.uplinks : 0; fe.kw = fe.tors * NET.torKW + fe.spines * NET.switchKW;
    }
    const mg = { switches: cp.mgmt ? racks + netRacks : 0, cables: cp.mgmt ? hosts * 2 : 0 };
    const networkKW = fab.kw + fe.kw + mg.switches * NET.mgmtKW;
    const totalRacks = racks + netRacks;
    const fullRacks = nvl ? racks : Math.floor(res.servers / perRack);
    const lastRackServers = nvl ? 0 : res.servers - fullRacks * perRack;
    const blankU = (!nvl && cp.blanking) ? fullRacks * Math.max(0, rackU - reservedU - perRack * serverU) + (lastRackServers > 0 ? Math.max(0, rackU - reservedU - lastRackServers * serverU) : 0) : 0;
    const parts = [];
    const add = (cat, item, qty, note) => { if (qty > 0) parts.push({ cat, item, qty, note: note || "" }); };
    add("Compute", nvl ? `${g.name} rack (72 GPUs)` : `${g.name} server (${res.gps} GPUs, ${serverU}U)`, nvl ? racks : res.servers, nvl ? "Rack-scale system incl. NVLink switch trays" : `≈${serverKW.toFixed(1)} kW each`);
    if (nvl) add("Compute", "NVLink switch trays (inside racks)", racks * NET.nvlinkTraysPerRack, "Included in the rack");
    add("Racks", `${rackU}U compute rack`, racks, `${cooling === "liquid" ? "Direct liquid cooled" : cooling === "rdhx" ? "Rear-door heat exchanger" : "Air cooled"} · up to ${capKW} kW`);
    add("Racks", `${I.rackU}U network rack`, netRacks, "GPU fabric switches");
    if (fabricNeeded) {
      const tech = I.fabricType === "eth" ? "Ethernet (RoCE)" : "InfiniBand";
      const swT = link >= 1600 ? NET.switchTbpsFast : NET.switchTbps;
      add("GPU fabric", `GPU network card ${link}G (${tech})`, fab.gpuLinks, "One per GPU");
      add("GPU fabric", `Leaf switch ${swT} Tb/s`, fab.leaves, fab.tiers > 1 ? `${fab.down} down / ${fab.up} up × ${link}G` : "Single switch");
      add("GPU fabric", `Spine switch ${swT} Tb/s`, fab.spines, "");
      add("GPU fabric", `Super-spine switch ${swT} Tb/s`, fab.supers, "Three-tier fabric");
      add("GPU fabric", `Fibre links (GPU–leaf, leaf–spine${fab.supers ? ", spine–super-spine" : ""})`, fab.gpuLinks + fab.leafSpineLinks + fab.spineSuperLinks, `${I.oversub}:1 oversubscription`);
      add("GPU fabric", "Optical transceivers", fab.transceivers, "Two per fibre link");
    }
    if (cp.frontend) {
      add("Front-end network", `Top-of-rack switch (${fe.gbps}G)`, fe.tors, "Two per rack");
      add("Front-end network", "Front-end spine switch", fe.spines, "");
      add("Front-end network", `Server links ${fe.gbps}G (copper, in rack)`, fe.serverLinks, `${NET.frontEndPortsPerServer} per server`);
      add("Front-end network", "Optical transceivers (uplinks)", fe.transceivers, "");
    }
    if (cp.mgmt) { add("Management", "1G management switch", mg.switches, "One per rack"); add("Management", "Management cables (Cat6)", mg.cables, "BMC + host"); }
    if (cp.optics) add("Cabling", "Patch panel (1U)", totalRacks, "One per rack");
    if (cp.pdu) add("Power", "Rack PDU (A/B feeds)", totalRacks * 2, "Two per rack");
    if (cp.blanking) add("Racks", "Blanking panels (U)", blankU, "Fill empty slots for airflow");
    res.itKW = computeKW + networkKW;
    res.facKW = res.itKW * C.pue;
    res.infra = { rackU, serverU, serverKW, serverKg, perRack, racks, netRacks, totalRacks, fullRacks, lastRackServers, rackKW, rackKg, limitBy,
      cooling, capKW, reservedU, rows: Math.ceil(totalRacks / (I.racksPerRow || FAC.racksPerRow)),
      floorM2: totalRacks * FAC.rackFootprintM2 * FAC.aisleFactor, computeKW, networkKW, liquidKW: cooling === "liquid" ? res.itKW : 0,
      fabric: fab, frontEnd: fe, mgmt: mg, parts, warnings, nvl, comps: cp, settings: I };
  }

  /* ------------------------------------------------------------------ rough cost estimate */
  function costEst(res, inp) {
    if (res.infeasible) return null;
    const g = res.g, ci = inp.cost || {};
    const [plo, phi] = (ci.gpu === g.id && ci.plo > 0 && ci.phi > 0) ? [ci.plo, ci.phi] : g.price;
    const base = SERVER_BASE[g.form] || SERVER_BASE.SXM;
    const slots = res.servers * (res.gps || 1);
    const years = ci.years || 3, kwh = ci.kwh ?? 0.12, util = (ci.util || 50) / 100, maint = (ci.maint ?? 10) / 100;
    const hwLo = res.gpus * plo + slots / 8 * base[0], hwHi = res.gpus * phi + slots / 8 * base[1];
    const capLo = hwLo * (1 + C.netLo), capHi = hwHi * (1 + C.netHi);
    const hours = 8760 * years;
    const enLo = res.facKW * C.drawLo * hours * kwh, enHi = res.facKW * C.drawHi * hours * kwh;
    const mLo = capLo * maint * 0.8 * years, mHi = capHi * maint * 1.2 * years;
    const tcoLo = capLo + enLo + mLo, tcoHi = capHi + enHi + mHi;
    const tokens = res.aggTps * util * hours * 3600;
    return { plo, phi, gpuLo: res.gpus * plo, gpuHi: res.gpus * phi, capLo, capHi, enLo, enHi, mLo, mHi, tcoLo, tcoHi, mid: (tcoLo + tcoHi) / 2,
      perMLo: tokens > 0 ? tcoLo / tokens * 1e6 : NaN, perMHi: tokens > 0 ? tcoHi / tokens * 1e6 : NaN, years, kwh, util, maint };
  }

  /* ------------------------------------------------------------------ all GPUs */
  function computeAll(inp) {
    const m = modelFrom(inp);
    const all = PD.gpus.map(g => { const r = estimate(m, g, inp); r.cost = costEst(r, inp); return r; });
    const key = {
      servers: (a, b) => (b.fitsServer - a.fitsServer) || (a.servers - b.servers) || (a.facKW - b.facKW) || (a.gpus - b.gpus),
      power: (a, b) => (a.facKW - b.facKW) || (a.servers - b.servers),
      cost: (a, b) => ((a.cost ? a.cost.mid : Infinity) - (b.cost ? b.cost.mid : Infinity)) || (a.facKW - b.facKW),
      gpus: (a, b) => (a.gpus - b.gpus) || (a.facKW - b.facKW)
    }[inp.rankBy || "servers"];
    const ranked = [...all].sort((a, b) => (a.infeasible - b.infeasible) || key(a, b));
    const sel = all.find(r => r.g.id === inp.gpu);
    return { inp, m, all, ranked, best: ranked[0], sel, when: new Date(), calibration: calibrationFactors() };
  }

  const E = { DEFAULT_INFRA, modelFrom, tflopsFor, nextPow2, offlineTps, calibrationFactors, resetCalibration, estimate, costEst, computeAll, infraOf };
  root.PlannerEngine = E;
  if (typeof module !== "undefined" && module.exports) module.exports = E;
})(typeof window !== "undefined" ? window : globalThis);
