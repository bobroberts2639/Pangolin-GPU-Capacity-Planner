/* Pangolin GPU Planner – planning drawings (rack elevation and network diagram) as SVG strings.
 * Pure functions of an estimate result (see js/engine.js). Drawn on a white "sheet" so they print well.
 * Every drawing carries a "planning drawing – not for construction" title block. */
(function (root) {
  "use strict";
  const COL = {
    compute: { f: "#EEEDFE", s: "#534AB7", t: "#26215C" },
    network: { f: "#E1F5EE", s: "#0F6E56", t: "#04342C" },
    power: { f: "#FAEEDA", s: "#854F0B", t: "#412402" },
    nvlink: { f: "#FBEAF0", s: "#993556", t: "#4B1528" },
    passive: { f: "#F1EFE8", s: "#5F5E5A", t: "#2C2C2A" },
    blank: { f: "#FFFFFF", s: "#B4B2A9", t: "#5F5E5A" }
  };
  const FONT = "font-family:Segoe UI,Arial,Helvetica,sans-serif";
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const n0 = v => Number(v).toLocaleString(undefined, { maximumFractionDigits: 0 });
  const n1 = v => Number(v).toLocaleString(undefined, { maximumFractionDigits: 1, minimumFractionDigits: v < 100 ? 1 : 0 });
  const short = name => String(name).replace(/^NVIDIA |^AMD Instinct /, "");
  function text(x, y, s, size, fill, anchor, weight) {
    return `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="${anchor || "start"}" dominant-baseline="central"${weight ? ` font-weight="${weight}"` : ""} style="${FONT}">${esc(s)}</text>`;
  }
  function box(x, y, w, h, c, dashed, rx) {
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx ?? 2}" fill="${c.f}" stroke="${c.s}" stroke-width="0.8"${dashed ? ' stroke-dasharray="4 3"' : ""}/>`;
  }
  function titleBlock(x, y, w, meta) {
    const h = 74;
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff" stroke="#444" stroke-width="0.8"/>` +
      text(x + 10, y + 15, "Planning drawing – not for construction", 11, "#222", "start", 600) +
      text(x + 10, y + 33, meta.line1 || "", 10, "#444") +
      text(x + 10, y + 49, meta.line2 || "", 10, "#444") +
      text(x + 10, y + 65, `Pangolin GPU Planner v3 · ${meta.date || new Date().toLocaleDateString()}`, 10, "#666");
  }
  function legend(x, y, items) {
    return items.map(([c, label, dashed], i) => box(x, y + i * 20, 16, 12, COL[c], dashed, 2) + text(x + 24, y + i * 20 + 6, label, 11, "#333")).join("");
  }
  const svgOpen = (h, title) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 ${h}" width="680" height="${h}" role="img"><title>${esc(title)}</title>` +
    `<rect x="0" y="0" width="680" height="${h}" fill="#ffffff"/>`;

  /* ---------------- rack elevation (front view of one typical compute rack) ---------------- */
  function rackSvg(res, meta) {
    meta = meta || {};
    const I = res.infra, g = res.g, U = I.rackU, cp = I.comps;
    const px = U > 48 ? 11 : 12, top = 46, left = 120, w = 230, H = U * px;
    const devs = [];   // {u0: bottom U (1-based), h, c, label, sub, dashed}
    let t = U;
    if (cp.optics) { devs.push({ u0: t, h: 1, c: "passive", label: "Patch panel" }); t--; }
    if (cp.mgmt) { devs.push({ u0: t, h: 1, c: "network", label: "Management switch 1G" }); t--; }
    if (cp.frontend) {
      devs.push({ u0: t, h: 1, c: "network", label: `Top-of-rack B · ${I.frontEnd.gbps}G` }); t--;
      devs.push({ u0: t, h: 1, c: "network", label: `Top-of-rack A · ${I.frontEnd.gbps}G` }); t--;
    }
    let used = U - t;
    if (I.nvl) {
      const seq = [["power", "Power shelves", 4], ["compute", "Compute tray · 4 GPUs", 10, 1], ["nvlink", "NVLink switch tray", 9, 1], ["compute", "Compute tray · 4 GPUs", 8, 1], ["power", "Power shelves", 4]];
      for (const [c, label, count, each] of seq) {
        if (each) for (let k = 0; k < count && t >= 1; k++) { devs.push({ u0: t, h: 1, c, label }); t--; used++; }
        else { const h = Math.min(count, t); if (h > 0) { devs.push({ u0: t - h + 1, h, c, label: `${label} (${h}U)` }); t -= h; used += h; } }
      }
      if (t >= 1 && cp.blanking) devs.push({ u0: 1, h: t, c: "blank", label: `Blank / cooling manifold · ${t}U`, dashed: true });
    } else {
      const srv = I.perRack, sU = I.serverU;
      for (let i = 0; i < srv; i++) devs.push({ u0: 1 + i * sU, h: sU, c: "compute", label: `GPU server ${i + 1} · ${sU}U`,
        sub: `${res.gps} × ${short(g.name)} · ${n1(I.serverKW)} kW` });
      used += srv * sU;
      const gap = t - srv * sU;
      if (gap > 0 && cp.blanking) devs.push({ u0: srv * sU + 1, h: gap, c: "blank", label: `Blanking panels · ${gap}U`, dashed: true });
    }
    let s = "";
    // rack frame + U scale
    s += `<rect x="${left - 6}" y="${top - 6}" width="${w + 12}" height="${H + 12}" rx="3" fill="#fafafa" stroke="#333" stroke-width="1.2"/>`;
    for (let u = 1; u <= U; u++) if (u === 1 || u % 6 === 0 || u === U) s += text(left - 12, top + (U - u) * px + px / 2, `U${u}`, 10, "#555", "end");
    for (const d of devs) {
      const y = top + (U - (d.u0 + d.h - 1)) * px, hh = d.h * px;
      s += box(left, y + 0.5, w, hh - 1, COL[d.c], d.dashed, 1.5);
      if (d.sub && hh >= 34) {
        s += text(left + w / 2, y + hh / 2 - 8, d.label, 11, COL[d.c].t, "middle", 600) + text(left + w / 2, y + hh / 2 + 8, d.sub, 10, COL[d.c].t, "middle");
      } else s += text(left + w / 2, y + hh / 2, d.sub && hh >= 22 ? `${d.label} · ${d.sub}` : d.label, hh >= 14 ? 10.5 : 9.5, COL[d.c].t, "middle", d.c === "compute" ? 600 : null);
    }
    // summary panel
    const sx = 392, sw = 270;
    const coolTxt = I.cooling === "liquid" ? "Direct liquid cooling" : I.cooling === "rdhx" ? "Rear-door heat exchanger" : "Air cooling";
    const gpusRack = I.nvl ? 72 : I.perRack * res.gps;
    const lines = [
      [`${U}U rack · ${coolTxt}`, 0],
      [I.nvl ? "1 NVL72 system (72 GPUs)" : `${I.perRack} server${I.perRack > 1 ? "s" : ""} · ${gpusRack} GPUs`, 0],
      [`≈${n1(I.rackKW)} kW IT (limit ${n0(I.capKW)} kW)`, 0],
      [`Weight ≈ ${n0(I.rackKg)} kg`, 0],
      [`Rack units used: ${Math.min(U, used)} of ${U}`, 0],
      [I.nvl ? "Rack-scale system" : `Servers per rack limited by ${I.limitBy}`, 0]
    ];
    s += `<rect x="${sx}" y="${top - 6}" width="${sw}" height="${30 + lines.length * 19}" rx="4" fill="#fff" stroke="#999" stroke-width="0.8"/>`;
    s += text(sx + 12, top + 10, "Typical compute rack", 12.5, "#222", "start", 600);
    lines.forEach(([l], i) => { s += text(sx + 12, top + 32 + i * 19, l, 11, "#333"); });
    let ly = top + 40 + lines.length * 19;
    const count = I.nvl ? [`${I.racks} NVL72 rack${I.racks > 1 ? "s" : ""}`] :
      [`${I.fullRacks} full rack${I.fullRacks === 1 ? "" : "s"} like this`, ...(I.lastRackServers > 0 ? [`+1 rack with ${I.lastRackServers} server${I.lastRackServers > 1 ? "s" : ""}`] : [])];
    if (I.netRacks) count.push(`+${I.netRacks} network rack${I.netRacks > 1 ? "s" : ""}`);
    count.push(`Total: ${I.totalRacks} rack${I.totalRacks > 1 ? "s" : ""} · ${I.rows} row${I.rows > 1 ? "s" : ""}`);
    s += `<rect x="${sx}" y="${ly}" width="${sw}" height="${18 + count.length * 18}" rx="4" fill="#fff" stroke="#999" stroke-width="0.8"/>`;
    count.forEach((l, i) => { s += text(sx + 12, ly + 16 + i * 18, l, 11, "#333", "start", i === count.length - 1 ? 600 : null); });
    ly += 30 + count.length * 18;
    s += legend(sx + 4, ly, [["compute", I.nvl ? "Compute trays" : "GPU servers"], ...(I.nvl ? [["nvlink", "NVLink switch trays"], ["power", "Power shelves"]] : []),
      ["network", "Network switches"], ["passive", "Patch panel"], ["blank", "Blank / reserved", true]]);
    const tbY = Math.max(ly + 20 * (I.nvl ? 6 : 4) + 10, top + H - 74);
    s += titleBlock(sx, tbY, sw, { line1: meta.line1 || `${short(g.name)} · ${res.gpus} GPUs · ${res.servers} server${res.servers > 1 ? "s" : ""}`, line2: meta.line2 || "Front view · rear PDUs (A/B) not shown", date: meta.date });
    const h = Math.max(top + H + 30, tbY + 74 + 16);
    s = svgOpen(h, `Rack elevation – ${g.name}`) + text(20, 20, `Rack elevation · ${g.name} · front view`, 14, "#222", "start", 600) + s;
    if (I.nvl) s += text(left, top + H + 18, "Approximate NVL72 layout – check the vendor rack drawing.", 10, "#666");
    return s + "</svg>";
  }

  /* ---------------- network diagram ---------------- */
  function row(n, maxShow, x0, x1, y, h, c, labelFn, subFn) {
    const shown = Math.min(n, maxShow), more = n - shown, slots = shown + (more > 0 ? 1 : 0);
    const gap = 10, w = Math.min(170, ((x1 - x0) - gap * (slots - 1)) / slots);
    const total = slots * w + gap * (slots - 1), start = x0 + ((x1 - x0) - total) / 2;
    let s = ""; const centers = [];
    for (let i = 0; i < shown; i++) {
      const x = start + i * (w + gap); centers.push(x + w / 2);
      s += box(x, y, w, h, COL[c], false, 6) + text(x + w / 2, y + h / 2 - (subFn ? 7 : 0), labelFn(i), w < 80 ? 10 : 11.5, COL[c].t, "middle", 600);
      if (subFn) s += text(x + w / 2, y + h / 2 + 9, subFn(i), w < 80 ? 9 : 10, COL[c].t, "middle");
    }
    if (more > 0) { const x = start + shown * (w + gap); s += box(x, y, w, h, COL.blank, true, 6) + text(x + w / 2, y + h / 2, `+${n0(more)} more`, 11, "#555", "middle"); }
    return { s, centers };
  }
  function mesh(a, ya, b, yb, color, width, opacity) {
    let s = `<g stroke="${color}" stroke-width="${width}" opacity="${opacity}">`;
    for (const x1 of a) for (const x2 of b) s += `<line x1="${x1.toFixed(1)}" y1="${ya}" x2="${x2.toFixed(1)}" y2="${yb}"/>`;
    return s + "</g>";
  }
  function netSvg(res, meta) {
    meta = meta || {};
    const I = res.infra, F = I.fabric, FE = I.frontEnd, g = res.g;
    let s = "", y = 46, summary = [];
    const rackLabel = i => I.nvl ? `NVL72 rack ${i + 1}` : `Rack ${String.fromCharCode(65 + Math.floor(i / 99))}${String(i % 99 + 1).padStart(2, "0")}`;
    const racksN = I.racks;
    if (F.needed) {
      const rails = Math.min(I.nvl ? 8 : res.gps, 8);
      const leafSub = i => {
        if (F.tiers === 1) return `${F.radix} × ${F.link}G`;
        if (F.leaves < rails) { const a = Math.floor(i * rails / F.leaves) + 1, b = Math.max(a, Math.floor((i + 1) * rails / F.leaves)); return a === b ? `Rail ${a}` : `Rails ${a}–${b}`; }
        return `Rail ${(i % rails) + 1}`;
      };
      const tiers = [];
      if (F.supers) tiers.push({ n: F.supers, c: "network", l: i => `Super-spine ${i + 1}`, sub: null });
      if (F.spines) tiers.push({ n: F.spines, c: "network", l: i => `Spine ${i + 1}`, sub: null });
      tiers.push({ n: F.leaves, c: "network", l: i => F.tiers === 1 ? "GPU fabric switch" : `Leaf ${i + 1}`, sub: leafSub });
      tiers.push({ n: racksN, c: "compute", l: rackLabel, sub: () => I.nvl ? "72 GPUs" : `${Math.min(I.perRack, res.servers)} srv · ${Math.min(I.perRack, res.servers) * res.gps} GPUs` });
      const maxShow = [4, 4, 8, 6];
      const rowsOut = [];
      tiers.forEach((t, k) => {
        const m = k === tiers.length - 1 ? 6 : (k === tiers.length - 2 ? 8 : 4);
        const r = row(t.n, m, 24, 656, y, 46, t.c, t.l, t.sub);
        rowsOut.push({ ...r, y }); y += 46 + 64;
      });
      for (let k = 0; k < rowsOut.length - 1; k++) {
        const a = rowsOut[k], b = rowsOut[k + 1];
        const last = k === rowsOut.length - 2;
        s += mesh(a.centers, a.y + 46, b.centers, b.y, last ? "#7F77DD" : "#1D9E75", last ? 0.6 : 0.8, last ? 0.5 : 0.7);
      }
      s += rowsOut.map(r => r.s).join("");
      y -= 64 - 18;
      const tech = I.settings.fabricType === "eth" ? "Ethernet (RoCE)" : "InfiniBand";
      summary = [
        `GPU fabric (${tech}): ${n0(F.gpuLinks)} GPUs × ${F.link}G, ${F.tiers}-tier${F.tiers > 1 ? " rail-optimised leaf/spine" : " single switch"}, ${I.settings.oversub}:1 ${I.settings.oversub === 1 ? "(non-blocking)" : "oversubscribed"}`,
        `Switches: ${n0(F.leaves)} leaf${F.spines ? ` · ${n0(F.spines)} spine` : ""}${F.supers ? ` · ${n0(F.supers)} super-spine` : ""} · ${n0(F.gpuLinks + F.leafSpineLinks + F.spineSuperLinks)} fibre links${F.transceivers ? ` · ${n0(F.transceivers)} optics` : ""}`,
        I.nvl ? "NVLink connects the 72 GPUs inside each NVL72 rack (scale-up)" : `NVLink connects the GPUs inside each server (scale-up); a model copy spans ${res.rep} GPUs`
      ];
    } else {
      // front-end network only
      const tiers = [];
      if (FE.spines) tiers.push({ n: FE.spines, c: "network", l: i => `Front-end spine ${i + 1}`, sub: null });
      else tiers.push({ n: 1, c: "passive", l: () => "Existing data-centre network", sub: null });
      tiers.push({ n: racksN, c: "compute", l: rackLabel, sub: () => I.comps.frontend ? `ToR A/B · ${FE.gbps}G` : "servers" });
      const rowsOut = [];
      tiers.forEach((t, k) => { const r = row(t.n, k === 0 ? 4 : 6, 24, 656, y, 46, t.c, t.l, t.sub); rowsOut.push({ ...r, y }); y += 46 + 64; });
      s += mesh(rowsOut[0].centers, rowsOut[0].y + 46, rowsOut[1].centers, rowsOut[1].y, "#1D9E75", 0.8, 0.7);
      s += rowsOut.map(r => r.s).join("");
      y -= 64 - 18;
      summary = [
        `No GPU fabric needed: each model copy (${res.rep} GPU${res.rep > 1 ? "s" : ""}) fits inside one ${I.nvl ? "NVL72 rack" : "server"}.`,
        I.comps.frontend ? `Front-end: ${n0(FE.tors)} top-of-rack switches (2 per rack), ${n0(FE.serverLinks)} server links at ${FE.gbps}G${FE.spines ? `, ${FE.spines} spines` : ""}` : "Front-end network not included",
        I.comps.mgmt ? `Management: ${n0(I.mgmt.switches)} × 1G switches, ${n0(I.mgmt.cables)} cables` : "Management network not included"
      ];
    }
    s += `<rect x="24" y="${y}" width="632" height="${18 + summary.length * 18}" rx="4" fill="#fff" stroke="#999" stroke-width="0.8"/>`;
    summary.forEach((l, i) => { s += text(36, y + 16 + i * 18, l, 11, "#333"); });
    y += 30 + summary.length * 18;
    s += legend(30, y + 6, [["network", "Switches"], ["compute", I.nvl ? "NVL72 racks" : "GPU server racks"], ["blank", "More not shown", true]]);
    s += titleBlock(386, y, 270, { line1: meta.line1 || `${short(g.name)} · ${n0(res.gpus)} GPUs · ${I.totalRacks} rack${I.totalRacks > 1 ? "s" : ""}`, line2: meta.line2 || (F.needed ? "GPU fabric (scale-out) view" : "Front-end network view"), date: meta.date });
    const h = y + 74 + 16;
    const title = F.needed ? `GPU fabric · ${g.name}` : `Front-end network · ${g.name}`;
    return svgOpen(h, title) + text(20, 20, F.needed ? `Network diagram · GPU fabric (scale-out) · ${g.name}` : `Network diagram · front-end · ${g.name}`, 14, "#222", "start", 600) + s + "</svg>";
  }

  root.PlannerDiagrams = { rackSvg, netSvg };
})(typeof window !== "undefined" ? window : globalThis);
