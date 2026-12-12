# Contributing

Thanks for helping improve the Pangolin GPU Planner.

## Updating data (most common)
1. Edit `js/data.js`. Keep everything after `window.PLANNER_DATA =` strict JSON (double quotes, no comments or trailing commas).
2. Set `src` (vendor datasheet or model card preferred) and `checked` (YYYY-MM) on new or changed entries, and cite the source in the pull request. Mark unpublished figures with `"est": true` (models) or `"prelim": true` (GPUs) and explain in `note`.
3. Bump `dataDate`, and bump `CACHE` in `sw.js` so installed apps refresh.
4. Run `python scripts/data_tool.py validate` and `pytest -q tests`. If reference values change on purpose, update `tests/test_engine.py` and say why in `CHANGELOG.md`.

## Changing the estimation engine
The engine exists twice: `js/engine.js` (`estimate`, `costEst`, `computeAll`, `calibrationFactors`) and `python/pangolin_planner.py`. Change both in the same pull request. `tests/test_parity.py` runs both on random scenarios (Node.js required) and fails on any difference. Update the reference tests if results change on purpose.

## Redundancy and resiliency
For any new feature, say in the pull request how it handles failure: what happens when a server, rack, switch, power feed or cooling unit is lost, and whether the user can choose the level of redundancy. See "Going forward" in [ROADMAP.md](ROADMAP.md).

## Benchmarks
Add published results to `benchmarks` in `js/data.js`: output tokens/s **per GPU**, offline scenario, with the input/output lengths used, a source URL and date. Prefer MLPerf Inference Closed results or reproducible open benchmarks.

## Glossary
Plain-English explanations live in `js/glossary.js`. Keep each to one or two sentences for a reader without a data-centre background, then run `python scripts/data_tool.py glossary-md`.

## Prices
Prices are deliberately coarse **[low, high] ranges** and must keep the caveat emptor wording wherever costs are shown. Please don't add single-point prices or anything that reads as a quote.

## Style
- The web app stays dependency-free (no build step, works from `file://`).
- Python: standard library for the engine; pandas/matplotlib only in helpers and the notebook.
- Clear notes over clever code: planners are read by people deciding where money goes.

## Reporting issues
Please include the inputs (or an exported scenarios `.json`), what you expected and what you saw.
