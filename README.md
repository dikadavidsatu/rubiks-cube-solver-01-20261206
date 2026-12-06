# Rubik's Cube solver — short two-phase search

[![make.fun · rubiks-cube-solver-01-run-20261206](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/dikadavidsatu/rubiks-cube-solver-01-20261206/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/dikadavidsatu/rubiks-cube-solver-01-20261206/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)

A Node 22 program (`main.ts`, no dependencies) that solves ten scrambled
3x3x3 cubes, one `cube.txt` facelet string per instance, writing a short
half-turn-metric move sequence to each `solution.txt`.

## How it works

Kociemba's two-phase algorithm, implemented from the cubie geometry up:
move tables are derived by rotating cubie positions in 3D, coordinates
(twist, flip, slice, corner/edge/slice permutations) get move tables, and
four BFS pruning tables (twist+slice, flip+slice, corner+slice-perm,
edge+slice-perm) guide the search.

Instead of stopping at the first solution, it enumerates phase-1 prefixes
of increasing length, solves phase 2 optimally for each prefix that beats
the incumbent, and repeats the whole search on six views of the cube: the
cube itself, its two axis conjugations (a different axis as U/D), and the
inverses of all three. All views share one best length, so later views
only hunt for something strictly shorter.

The search is budgeted by node count, never by the clock, so two runs on
the same set answer byte for byte. On the kit's practice set it answers
16–20 moves (mean 18.8) in about 19 s; on 30 random 16–18-move scrambles
it answered 14–20 moves (mean about 18.3), every solution verified by
replaying it on the scrambled cube.

## Run

```sh
MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

Without the environment variables it reads `/input/<id>/cube.txt` and
writes `/output/<id>/solution.txt`.
