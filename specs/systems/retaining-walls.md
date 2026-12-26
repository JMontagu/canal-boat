---
id: retaining-walls
title: Retaining walls
status: draft
owner:
updated: 2026-12-20
baseline: 0.0.13-alpha
code: [src/core/retaining.ts, src/core/game.ts, src/view/retainingWalls.ts, src/view/masonry.ts]
tests:
  [tests/retaining.test.ts, tests/retainingWalls.test.ts, tests/game.test.ts, tests/masonry.test.ts]
---

# Retaining walls

## Goal

Water must never look as if it floats above the land. Where a bank is too low to hold the water,
masons raise a stone wall, so the canal stays believable on side slopes.

## Behaviour

- After the crew digs a line, the game finds banks where the ground is more than a tolerance below
  the water's edge. These are only ever on the downhill bank.
- It plans continuous walls there: short gaps between floating stretches are bridged, each end is
  extended a little, and single stray spots are dropped. The same ground always gives the same plan.
- Each wall stands just outside the water, at the same offset the stone banks use, from below the
  low ground to a little above the water.
- The masons raise the walls in order along the canal, at the wall speed, each stretch rising over
  the rise time, with chisel taps. The camera follows the masons.
- The water stops at the face of a built wall and keeps its full width on the other bank. A wall
  not yet built does not hold water back.
- While the masons work, digging, the lock and undo are blocked. On level ground nothing is built
  and the game goes straight back to idle.
- Undo removes the walls with their line; redo brings them back at once at full height.

## Acceptance criteria

- [ ] AC-1: No walls on level ground or gentle slopes the banks can follow. (check:
      `tests/retaining.test.ts` › "finds nothing on level ground", "finds nothing on a gentle
      slope…"; `tests/game.test.ts` › "builds nothing, and goes straight back to idle, on level
      ground")
- [ ] AC-2: Walls go on the downhill bank only, as one continuous run. (check:
      `tests/retaining.test.ts` › "plans a continuous wall along the downhill bank only";
      `tests/game.test.ts` › "builds on the downhill bank only")
- [ ] AC-3: The order is dig, then build, then idle; walls rise in order at the wall speed. (check:
      `tests/game.test.ts` › "digs first, then the masons build walls…", "raises the walls in
      order…")
- [ ] AC-4: Water stops at a built wall's face and is not held by unbuilt walls. (check:
      `tests/waterMesh.test.ts` › "Water at retaining walls" tests)
- [ ] AC-5: Digging, the lock and undo are blocked while the masons work. (check:
      `tests/game.test.ts` › "blocks digging, the lock and undo while the masons work")
- [ ] AC-6: Undo and redo remove and restore walls with their line. (check: `tests/game.test.ts` ›
      "is undone together with the line…"; `tests/retainingWalls.test.ts` › "keeps the walls when
      the line is undone and redone…")
- [ ] AC-7: A stricter tolerance raises more walls; a faster wall speed builds faster. (check:
      `tests/game.test.ts` › "raises more walls when the tolerance is stricter", "builds faster
      when the wall speed is raised")

## Tuning

`canal.wallSpeed`, `wallRise`, `wallTolerance`.

## Out of scope

- Embankments, and walls as a player-placed structure.

## Decisions

- 2026-12-20: Retaining walls are confirmed as the answer to floating water, replacing the
  original design.
- 2026-12-27: Embankments replace these walls on low banks. A small wall stays only where an
  embankment's slope would run into something protected (see [pounds](pounds.md)).

## Open questions

-
