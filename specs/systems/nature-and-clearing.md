---
id: nature-and-clearing
title: Nature and clearing
status: draft
owner:
updated: 2026-12-20
baseline: 0.0.13-alpha
code:
  [src/core/nature.ts, src/core/mapgen.ts, src/core/game.ts, src/view/trees.ts, src/view/flowers.ts]
tests:
  [
    tests/nature.test.ts,
    tests/trees.test.ts,
    tests/flowers.test.ts,
    tests/game.test.ts,
    tests/mapgen.test.ts,
  ]
---

# Nature and clearing

## Goal

Woods and wildflowers make the land feel alive, and clearing them before the dig makes each
approved line feel like real work on the landscape.

## Behaviour

- **Woodland** grows from the map seed: sparse but present on flat ground, thick on steep slopes
  and up on the hills, in loose clumps, with a mix of light and dark foliage and sizes. About 360
  trees on a typical map. Trees look exactly like the village trees. Woods keep off the lock, the
  dock, both supply canals, the village clearing and the map edge.
- **Wildflowers** grow in small mixed-colour patches on gentle ground, away from the canals and
  the village.
- **Clearing:** when a line is approved, every tree and flower within the reach of the banks is
  cleared first, all starting together, before any digging begins. Nothing beyond the canal's
  width is touched.
  - Trees shake under three blows, fall away from the canal, rest and fade out.
  - Flowers droop, turn brown and shrink away.
  - Chopping and rustling sounds play.
- While clearing, everything else is blocked, the flags stay standing, and the camera follows.
  If nothing is in the way, the game goes straight to digging.
- Undo grows the cleared trees and flowers back in their own colours; redo clears them again. An
  already-cleared tree is never cleared twice.

## Acceptance criteria

- [ ] AC-1: Woods and flowers follow the seed and differ between seeds. (check:
      `tests/mapgen.test.ts` › "follows the map seed…")
- [ ] AC-2: Trees are thick on slopes and hills, sparse but present on flat ground, and keep off the
      protected areas. (check: `tests/mapgen.test.ts` › "woodland and wildflowers" tests)
- [ ] AC-3: Density settings scale the woods and flowers; zero leaves only the village trees.
      (check: `tests/mapgen.test.ts` › "scales with the density setting…")
- [ ] AC-4: An approved line clears trees and flowers in the way, together, before digging starts,
      and only within the canal's reach. (check: `tests/game.test.ts` › "clearing trees and flowers
      before the digging" tests)
- [ ] AC-5: Chopped trees fall away from the canal. (check: `tests/game.test.ts` › "has each chopped
      tree fall away from the canal"; `tests/trees.test.ts`)
- [ ] AC-6: Undo restores cleared trees and flowers and leaves others alone; redo clears again.
      (check: `tests/game.test.ts` › "puts them back when the line is undone…";
      `tests/trees.test.ts`, `tests/flowers.test.ts` › "grows back…", "comes back…")
- [ ] AC-7: The dock is reachable through the woods on several seeds. (check: `tests/game.test.ts` ›
      "still lets the player dig the route to the dock through the woods, on several seeds")
- [ ] AC-8: Chop and wilt durations follow the settings. (check: `tests/nature.test.ts`,
      `tests/trees.test.ts`, `tests/flowers.test.ts` › "takes as long as…")

## Tuning

`nature.treeDensity`, `flowerDensity` (both apply on a new map), `chopTime`, `wiltTime`.

## Out of scope

- Trees or flowers as an obstacle or cost; regrowth over time.

## Decisions

- 2026-12-20: Woods, wildflowers and clearing are confirmed, replacing the original design.

## Open questions

- Not in the original spec. Should clearing ever cost anything, or stay purely visual?
