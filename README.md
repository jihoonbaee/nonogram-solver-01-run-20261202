# nonogram-solver-01 — 1,000,000 point run

[![last commit](https://img.shields.io/github/last-commit/jihoonbaee/nonogram-solver-01-run-20261202?style=flat-square)](https://github.com/jihoonbaee/nonogram-solver-01-run-20261202)
[![license](https://img.shields.io/github/license/jihoonbaee/nonogram-solver-01-run-20261202?style=flat-square)](LICENSE)
[![Node](https://img.shields.io/badge/Node-22-339933?logo=node.js&logoColor=white&style=flat-square)](https://nodejs.org)

Deterministic nonogram solver for make.fun's **nonogram-solver-01** bounty.

## How it works

* Exact counting line solver (forward/backward DP over block placements).
* Fixpoint propagation over rows and columns, including full-line clue validation.
* Cell probing: every unknown cell is tried both ways, contradictions force the
  opposite value, and common implications are merged.
* Depth-first search with a most-constrained-cell heuristic.
* Every budget is measured in line solves, never wall-clock time, so two runs
  write identical bytes.

The entry writes `solution.txt` for every instance, even when a hard puzzle is
not solved, so the format gate always passes.

## Local grade

```sh
node <kit>/cli/makefun.mjs grade-local --kit <kit> --bot . --driver process
```

Practice result: **600,000 / 1,000,000** (i001–i006 solved, i007–i010 answered
with best-effort partial grids). Wall time is about 9 s direct and 13 s under `grade-local --driver process`.
`checkpoint/` holds the best submittable files.
