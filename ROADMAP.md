# Roadmap – Pangolin GPU Planner

Current release: **v3.0.0** (2026-12-01), live at https://bobroberts2639.github.io/Pangolin-GPU-Capacity-Planner/

## Going forward: redundancy and resiliency

Every new feature is evaluated for how it handles failure. Redundancy (spare capacity) and resiliency (staying up when something breaks) are options in the planner, not afterthoughts. Today the planner covers spare GPUs and servers (N+1, N+2, +10/20%, 2N), two top-of-rack switches per rack, and peak load. To evaluate next:

- **Failure domains:** spread model copies across racks (and rows) so losing one rack, switch or power feed takes out only part of the capacity. Report what the plan survives, e.g. *"keeps ≥ 90% of capacity if any one rack fails"*.
- **Power:** A/B power feeds and paired PDUs per rack, with N+1 or 2N options for UPS and generators (flagged as facility items, not sized in detail).
- **Cooling:** N+1 cooling units or CDUs for liquid-cooled racks, shown as a facility requirement.
- **Network:** a spare spine per fabric, dual-homed servers on the front-end network, and an option for two separate GPU-fabric planes.
- **Spares pool:** an on-site stock of spare GPUs, optics, cables and power supplies (e.g. 2–5%), listed in the parts list and costed.
- **Multi-site:** split a plan across two sites (active/active or active/standby) for disaster recovery.
- **Reporting:** a short "resiliency summary" in each report, shown on the rack elevation and network diagram where it helps, and included in every export.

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
- **Exports:** draw.io (editable, converts to Visio).
- **Calibration:** more benchmarks (Hopper H100, Ampere, MI325X, Rubin when published) and per-model factors where results allow; open serving-engine benchmarks (vLLM, SGLang).

## v3.2 – Nautobot integration (planned)

Export a capacity plan into [Nautobot](https://github.com/nautobot/nautobot) (Network to Code's open-source network source of truth), so a planned deployment can populate a **new or existing** Nautobot database instead of being re-typed.

**What gets exported** (as status *Planned*, so it never looks like live inventory): manufacturers and device types (GPU servers, switches, PDUs) → location and racks → devices with rack positions and roles → interfaces → cables (from the parts list and network diagram). Objects are matched by name, so re-running updates them rather than duplicating them.

Three steps, simplest first:
1. **Import bundle (no connection needed):** a "Nautobot export" button produces files in the right load order (manufacturers and device types first, cables last), for Nautobot's built-in import. Newer Nautobot versions import CSV, JSON and YAML and can update existing objects ("upsert"). The browser app stays offline and never needs credentials.
2. **Design Builder:** ship a Design Builder design in the repo. The planner exports only its *context* (racks, servers, switches, links). Design Builder's create-or-update actions then build or refresh the objects in one repeatable job, and the deployment can later be updated or removed as a unit.
3. **Direct sync (Python only):** `pangolin_planner.py` / the notebook push a plan through the Nautobot REST API (pynautobot), with a **dry-run diff first** and nothing written until confirmed. API tokens stay on the user's machine, never in the web app or the repo.

**Open questions to settle first:** target Nautobot version (2.4 vs 3.x; 3.0 changed some REST API defaults), naming conventions and roles to fit an existing database, which location/tenant to use, how to show GPUs (inventory items or modules), and whether to align with NVIDIA's Nautobot data-model apps for GPU clusters. Test against a local Nautobot in Docker before any real database.

## v3.3 – NetBox integration (planned)

Export a capacity plan into [NetBox](https://github.com/netbox-community/netbox), the open-source network source of truth from NetBox Labs, so a planned deployment can populate a **new or existing** NetBox database instead of being re-typed. This is a stand-alone component with its own export format, code and tests.

**What gets exported** (status *Planned*): manufacturers and device types (GPU servers, switches, PDUs) → site and racks → devices with rack positions and roles → interfaces → cables, power ports and power feeds. Objects are matched by name, so re-running updates them instead of duplicating them. Device types can come from the community device-type library where it has a match.

Three steps, simplest first:
1. **Import files (no connection needed):** a "NetBox export" button produces CSV/YAML files in load order (manufacturers and device types first, cables last) for NetBox's bulk import. The browser app stays offline and never needs credentials.
2. **Staged review with Branching:** load the plan into a NetBox branch (NetBox Branching plugin) so the team reviews what changes and merges it to the main database only when it is right.
3. **Direct sync (Python only):** `pangolin_planner.py` / the notebook push a plan through the NetBox REST API (pynetbox), or through the Diode ingestion service where it is installed, with a **dry-run diff first** and nothing written until confirmed. API tokens stay on the user's machine, never in the web app or the repo.

**Open questions to settle first:** target NetBox version (4.x), which plugins the target database already uses, naming conventions and roles to fit an existing database, which site and tenant to use, how to show GPUs (modules or inventory items), and whether power feeds and panels should be included. Test against a local NetBox in Docker before any real database.

## v3.4 – Build tiers and a colour refresh (planned)

### Build tier selector (light budget view)
A single selector that shifts the plan towards cheaper or more expensive builds, to give a slightly different perspective. It is meant for quick what-if numbers, not a full cost model.

| Tier | Leans towards |
|---|---|
| **Lean** (−2) | Lowest prices in each range, cheapest GPU that meets the targets, air cooling where possible, 2:1 oversubscribed network, copper over optics, minimal spares |
| **Economy** (−1) | Lower prices, cost weighted ahead of power and space |
| **Balanced** (0, default) | Today's behaviour |
| **Performance** (+1) | Higher prices, faster GPUs preferred, non-blocking network, N+1 throughout |
| **Premium** (+2) | Highest prices, newest GPUs, liquid cooling, full redundancy and a larger spares pool |

- **Optional budget cap:** enter a budget and the report says whether the plan fits, by how much it is over or under, and which tier or GPU would fit.
- **Tier comparison:** a small table of the same workload at all five tiers (GPUs, racks, power, rough cost range), so the trade-off is visible at a glance.
- Tiers change cost assumptions, ranking and defaults only; the estimates for memory, speed and latency stay the same. Redundancy never drops below what the user selected. The caveat emptor warning applies to every figure.

### Colour refresh (subtle)
Replace the main green accent (`#76b900`, which also reads as one GPU vendor's brand colour) with an **orange or purple** accent, keeping the overall look. Evaluate both:
- **Purple** stays clearly separate from the amber warnings and green "OK" states.
- **Orange** is warmer but sits close to the amber warning colour, so warnings would need a different shade.
- Check contrast (WCAG AA) on the dark theme and in print, and update the logo, icons, drawings and screenshots to match.

## Later (tabled)
- **Data-centre-friendly schematics:** block-level power and cooling one-line diagrams and row/pod floor layouts for facility and engineering teams.
- DXF (AutoCAD) export.

## Ideas parking lot
- Training / fine-tuning estimates (currently inference only).
- Prefix caching, speculative decoding, disaggregated prefill/decode in the model.
- Cloud rental vs. own-hardware comparison (with the same caveat emptor rules as costs).
