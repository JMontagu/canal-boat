---
id: map-generation
title: Map generation
status: draft
owner:
updated: 2026-12-20
baseline: 0.0.13-alpha
code: [src/core/mapgen.ts, src/core/heightmap.ts, src/core/noise.ts]
tests: [tests/mapgen.test.ts, tests/heightmap.test.ts, tests/noise.test.ts]
---

# Map generation

## Goal

A seeded map of rolling hills with a lock at A, a dock at B, a hill in the way and a guaranteed
route round it, so every map is solvable and a careless straight dig fails.

## Behaviour

- The terrain is a 256 x 256 height grid at 0.5 units per vertex (a 128 x 128 unit world; 1 unit
  is 1 metre), built from seeded noise. The same seed always gives the same map.
- The lock (A) and the dock (B) sit on flat pads at the lock level (6 units).
- A hill rises above the lock level on the straight line from A to B. A forgiving low route runs
  round it, staying within a slack below the lock level, so the map is solvable by construction.
- A short dry stub of canal is pre-dug beyond the lock.
- A **feeder (supply) canal** runs from the map edge to the back of the lock, on the side opposite
  the stub, on flat ground at the lock level, so the lock is always full.
- An **outflow canal** runs from the dock off the map edge, away from the dock, on flat ground at
  the lock level.
- A **village** stands on dead-flat ground at the lock level, clear of the lock, the dock, both
  supply canals, the guaranteed route, the straight line from A to B and the hill. See
  [village-and-people](village-and-people.md).
- **Woodland and wildflowers** are placed from the seed. See
  [nature-and-clearing](nature-and-clearing.md).
- The height grid keeps the original ground separate from the dug surface, samples bilinearly,
  raycasts for picking, and tracks dirty rectangles so only changed rows are re-uploaded.

## Acceptance criteria

- [ ] AC-1: Generation is deterministic for a seed and differs between seeds. (check:
      `tests/mapgen.test.ts` › "is deterministic for a seed", "differs between seeds")
- [ ] AC-2: The lock and dock stand on flat pads at the lock level. (check: `tests/mapgen.test.ts`
      › "puts a flat pad at the lock level under the lock and the dock")
- [ ] AC-3: A hill above the lock level stands on the straight line from A to B. (check:
      `tests/mapgen.test.ts` › "puts a hill above the lock level on the straight line from A to B")
- [ ] AC-4: On every tested seed, the guaranteed route fills to the dock and a straight dig stalls.
      (check: `tests/mapgen.test.ts` › "seed ${seed}: the route fills to the dock and a straight dig
      stalls")
- [ ] AC-5: The feeder canal runs from the map edge to the back of the lock, at the lock level, on
      the far side from the stub. (check: `tests/mapgen.test.ts` › "feeder canal" tests)
- [ ] AC-6: The outflow canal runs from the dock off the map edge at the lock level. (check:
      `tests/mapgen.test.ts` › "outflow canal" tests)
- [ ] AC-7: The map and route stay inside the grid. (check: `tests/mapgen.test.ts` › "keeps the
      whole map inside the grid and the route inside the map")
- [ ] AC-8: Editing the surface never changes the original ground, and dirty areas merge and clear.
      (check: `tests/heightmap.test.ts`)

## Tuning

- `map.seed` (default 7). Grid size, spacing, lock level, stub, dock radius and village flat are
  constants in `src/core/mapgen.ts` and `src/core/heightmap.ts`, not in the config.

## Out of scope

- Levels as data files, and level select.

## Decisions

- 2026-12-20: Levels are still to come. The single seeded sandbox map is for the alpha only.
- 2026-12-21: Map generation speed-ups must keep seeded maps byte-identical. Faster searches that
  change seeded paths (an early stop, a smaller window) need the owner's OK first. Generation takes
  about 145 ms.

## Open questions

- What a level is in data: a seed plus overrides, or hand-tuned terrain as in the original spec?
- Should the map constants (lock level, stub length, dock radius) move into the config?
