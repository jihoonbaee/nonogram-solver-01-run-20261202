# Build report — nonogram-solver-01-run-20261202

## Result

* Practice score: **600,000 / 1,000,000** (6 of 10 instances exactly solved).
* Passed format gate: yes, all 10 `solution.txt` files are written.
* Practice wall time: about 8 s (well under the 60 s limit and the 20 s target).
* Deterministic: budgets are counted in line solves; no clock is read.
* Entry size: a single self-contained `main.ts` plus documentation, far below 1 MiB.

## Solver

The entry is an exact line-counting solver:

1. A forward/backward DP counts every arrangement of a line's clue and returns
   the cells common to all arrangements.
2. A work queue propagates solved lines across rows and columns to a fixpoint.
   Completed lines are checked against their clues before being accepted.
3. A probing pass tries each unknown cell both ways. If a branch contradicts,
   the opposite value is forced; cells common to both branches are merged.
4. A depth-first search branches on the most constrained unknown cell, with a
   fixed work budget per instance.

The practice set is split into small, medium and large tiers. Small instances
are solved first, large instances get a short deterministic probe, and the
remaining budget is concentrated on the medium instances (the 44×43 instance
needs about 740k line-solve units).

## What was tried for the hard 60–70 tier

Several stronger search prototypes were evaluated:

* row-frontier automata with weighted row sampling and beam/DFS search,
* bidirectional row construction,
* exact row enumeration plus cell branching,
* group row-repair / large-neighbourhood repair,
* simulated annealing and min-conflicts on combined line-distance costs,
* a binary-state automaton CNF encoding with a CDCL SAT solver.

None solved the hardest practice instances reliably inside the wall budget, so
the submitted entry keeps the proven exhaustive solver and the format gate. The
hard tier remains the known gap to 1,000,000.

## Reproduce

```sh
node <kit>/cli/makefun.mjs grade-local --kit <kit> --bot . --driver process
```

`checkpoint/` contains the exact best files from this session.

## Extra generator sets

Five additional sets were drawn with the kit's generator using fixed seeds
(12345, 22222, 33333, 44444, 55555) and graded with the kit's scorer:

| seed  | score   | passed | time (process) |
|-------|---------|--------|----------------|
| 12345 | 600,000 | yes    | ~18.8 s        |
| 22222 | 600,000 | yes    | ~15.4 s        |
| 33333 | 600,000 | yes    | ~12.9 s        |
| 44444 | 400,000 | yes    | ~24.5 s        |
| 55555 | 600,000 | yes    | ~8.6 s         |

The variation comes from the medium 40–50 tier: most draws solve both medium
instances, while seed 44444 produced a 49×40 instance that needs more than the
fixed work budget. The hard 60–70 tier is consistently unsolved.
