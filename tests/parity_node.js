// Helper for tests/test_parity.py: reads a JSON array of inputs on stdin, runs the JS engine
// (js/engine.js) on each and prints a compact JSON summary per GPU.
globalThis.window = globalThis;
const path = require("path");
require(path.join(__dirname, "..", "js", "data.js"));
const E = require(path.join(__dirname, "..", "js", "engine.js"));
const f = v => (typeof v === "number" && Number.isFinite(v)) ? v : null;
let buf = ""; process.stdin.on("data", d => buf += d); process.stdin.on("end", () => {
  const out = JSON.parse(buf).map(inp => {
    const R = E.computeAll(inp);
    return { best: R.best.g.id, ranked: R.ranked.map(r => r.g.id), all: R.all.map(r => ({
      id: r.g.id, gpus: f(r.gpus), servers: f(r.servers), kw: f(r.facKW), tps: f(r.perUserTps), ttft: f(r.ttft),
      host: f(r.hostRecGB), cap: r.cost ? r.cost.capLo : null, tco: r.cost ? r.cost.tcoHi : null, limit: r.limit, cf: r.calFactor,
      racks: r.infra ? r.infra.totalRacks : null, perRack: r.infra ? r.infra.perRack : null, leaves: r.infra ? r.infra.fabric.leaves : null,
      spines: r.infra ? r.infra.fabric.spines : null, xcvr: r.infra ? r.infra.fabric.transceivers : null,
      parts: r.infra ? r.infra.parts.map(p => p.item + "=" + p.qty).join("|") : null, warn: r.infra ? r.infra.warnings.length : null })) };
  });
  process.stdout.write(JSON.stringify(out));
});
