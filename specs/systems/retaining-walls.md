---
id: retaining-walls
title: Retaining walls
status: draft
owner:
updated: 2026-12-27
baseline: 0.0.13-alpha
code:
  [
    src/core/retaining.ts,
    src/core/keepOut.ts,
    src/core/game.ts,
    src/view/retainingWalls.ts,
    src/view/masonry.ts,
  ]
tests:
  [
    tests/holdingWalls.test.ts,
    tests/retainingWalls.test.ts,
    tests/game.test.ts,
    tests/earthworksView.test.ts,
  ]
---

# Retaining walls

## Goal

Where earth can't be sloped, masons raise a stone wall to hold it, so the canal stays believable
in tight spots.

## Behaviour

- Low banks are embanked, not walled. A wall stands only where a slope would run into something that
  must stay: which places, and how the walls are planned, is in [pounds](pounds.md) (AC-8).
  A wall is worked out from the canal and the settings, so a live change that moves a slope moves
  its wall too.
- The masons raise the walls in order along the canal, at the wall speed, each stretch rising over
  the rise time, with chisel taps. The camera follows the masons.
- While the masons work, digging, the lock and undo are blocked. Where no wall or bridge is needed
  the game goes straight back to idle.
- Undo removes the walls with their line; redo brings them back at once at full height.

## Acceptance criteria

- AC-1 and AC-2 (walls along low, downhill banks) are retired: pounds AC-3, AC-4 and AC-8 replace
  them.
- [ ] AC-3: The order is dig, then build, then idle; walls rise in order at the wall speed. (check:
      `tests/game.test.ts` › "digs first, then the masons build their walls…", "raises the walls in
      order…")
- AC-4 (water stopping at a wall) is retired: these walls stand back from the water.
- [ ] AC-5: Digging, the lock and undo are blocked while the masons work. (check:
      `tests/game.test.ts` › "blocks digging, the lock and undo while the masons work")
- [ ] AC-6: Undo and redo remove and restore walls with their line. (check: `tests/game.test.ts` ›
      "is undone together with the line…"; `tests/retainingWalls.test.ts` › "goes when the line is
      undone…"; `tests/holdingWalls.test.ts` › "pounds AC-11")
- [ ] AC-7: A faster wall speed builds faster. (check: `tests/game.test.ts` › "builds faster when the
      wall speed is raised")

## Tuning

`canal.wallSpeed`, `wallRise`.

## Out of scope

- Walls as a player-placed structure.

## Decisions

- 2026-12-20: Retaining walls are confirmed as the answer to floating water, replacing the
  original design.
- 2026-12-27: Embankments replace these walls on low banks. A small wall stays only where an
  embankment's slope would run into something protected (see [pounds](pounds.md)).

## Open questions

-
