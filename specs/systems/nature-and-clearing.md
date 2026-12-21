---
id: nature-and-clearing
title: Nature and clearing
status: draft
owner:
updated: 2026-12-21
baseline: 0.0.13-alpha
code:
  [
    src/core/nature.ts,
    src/core/mapgen.ts,
    src/core/game.ts,
    src/core/clearing.ts,
    src/core/footprint.ts,
    src/core/clearables.ts,
    src/core/clearingPreview.ts,
    src/view/trees.ts,
    src/view/paperCutouts.ts,
    src/view/treeDrawings.ts,
    src/view/flowerDrawings.ts,
    src/view/flowers.ts,
  ]
tests:
  [
    tests/nature.test.ts,
    tests/trees.test.ts,
    tests/flowers.test.ts,
    tests/game.test.ts,
    tests/mapgen.test.ts,
    tests/clearing.test.ts,
    tests/footprint.test.ts,
    tests/clearingPreview.test.ts,
    tests/paperCutouts.test.ts,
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
- **Marked in the survey:** while the player aims a survey line, every tree the line would fell
  turns from its 3D model into a 1700s surveyor's drawing of a tree: an ink elevation (scalloped
  crown and top, hatched on the shaded side, trunk, ground line) on parchment, cut to its outline
  and stood where the tree is, at the tree's size, as two crossed cards so it reads from any side.
  Dark trees are hatched more densely. Every flower the line would clear turns into a botanist's
  drawing of itself, at its true size: a stem with two leaves and a five-petalled bloom in ink,
  laid over with a pale wash of the flower's own colour and lightly hatched on the shaded side, on
  cut-out parchment in the same crossed cards. Anything marked goes back to its 3D model as soon
  as the line moves away from it, and all of it does when the survey is approved or cancelled.
  The same holds for any kind of thing the works clear: each has its own drawing.
- **The works' footprint:** what a line fells is everything in the way of its works: the canal's
  cut, and any bridge and re-routed stretch of village path the line needs. A tree or flower
  within its margin (`treeClear`, `flowerClear`) of the edge of any of them is in the way. The
  survey marks exactly what will be cleared, worked out the same way.
- **Clearing:** when a line is approved, everything in its works' footprint starts to be
  cleared, all together: the trees under its bridges and on its re-routed path fall with the ones
  in its cut. Nothing beyond the footprint is touched.
  - Trees shake under three blows, fall away from the works, rest and fade out. The digging waits
    until the last tree is gone; the flowers in the way wilt and die meanwhile.
  - Flowers droop, turn brown and shrink away. They never hold up the digging: if only flowers
    are in the way, the crew starts at once while they wilt. A flower still wilting when the crew
    digs through it disappears at once. Any flower still wilting when the line is done (under a
    bridge or on a re-route) is gone then.
  - Chopping and rustling sounds play.
- While trees are being cleared, everything else is blocked, the flags stay standing, and the camera follows.
  If no tree is in the way, the game goes straight to digging.
- Undo grows the cleared trees and flowers back in their own colours; redo clears them again. An
  already-cleared tree is never cleared twice.

## Acceptance criteria

- [ ] AC-1: Woods and flowers follow the seed and differ between seeds. (check:
      `tests/mapgen.test.ts` › "follows the map seed…")
- [ ] AC-2: Trees are thick on slopes and hills, sparse but present on flat ground, and keep off the
      protected areas. (check: `tests/mapgen.test.ts` › "woodland and wildflowers" tests)
- [ ] AC-3: Density settings scale the woods and flowers; zero leaves only the village trees.
      (check: `tests/mapgen.test.ts` › "scales with the density setting…")
- [ ] AC-4: An approved line starts clearing the trees and flowers in the way together, digs only
      once the trees are down, and clears only within the canal's reach. (check: `tests/game.test.ts` › "clearing trees and flowers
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

- [ ] AC-9: While surveying, exactly the trees the line would clear are drawn as paper trees in
      place of their 3D models; moving the line away, cancelling or approving restores them.
      (check: `tests/clearingPreview.test.ts` › "what the survey would fell"; `tests/trees.test.ts`
      › "TreeField: trees the survey has marked"; `tests/paperCutouts.test.ts`)
- [ ] AC-10: Trees under a bridge the line needs, or on a re-routed stretch of path, are marked
      too, and are cleared with the line's other trees before digging; undo regrows them. (check:
      `tests/clearingPreview.test.ts` › "trees in the way of the path works")
- [ ] AC-11: While surveying, exactly the flowers the line would clear are drawn as paper flowers,
      at their true size and with a wash of their colour, in place of their 3D models; moving the
      line away, cancelling or approving restores them. (check: `tests/clearingPreview.test.ts` ›
      "flowers the survey would clear"; `tests/flowers.test.ts` › "FlowerField: flowers the survey
      has marked"; `tests/paperCutouts.test.ts` › "flowerPaper")
- [ ] AC-12: Only trees hold up the digging. A line with only flowers in the way starts digging at
      once; a flower still wilting is gone as soon as the cut reaches it; every cleared flower ends
      gone, and undo still regrows it. (check: `tests/game.test.ts` › "digs at once when only
      flowers are in the way…", "has a flower still wilting go at once…", "takes as long as…";
      `tests/clearing.test.ts` › "does not hold up the digging…", "settles only…", "has what is
      still being cleared go at once…")

## Tuning

`nature.treeDensity`, `flowerDensity` (both apply on a new map), `chopTime`, `wiltTime`,
`treeClear` (0.45), `flowerClear` (0.25): how near the edge of the works a tree or flower is
cleared.

## Out of scope

- Trees or flowers as an obstacle or cost; regrowth over time.

## Decisions

- 2026-12-20: Woods, wildflowers and clearing are confirmed, replacing the original design.
- 2026-12-21: Requested: the survey shows the trees a line would fell as 1700s surveyor drawings,
  standing paper trees of two crossed cards. Trees in the way of the village-path works count,
  and fall with the canal's trees before digging. What is in the way is one test over the works'
  footprint, for anything the canal clears, so flowers under a bridge or re-route wilt too.
- 2026-12-21: Requested: every static thing the works would destroy shows on paper during the
  survey, flowers next after trees, so the survey no longer shows trees only. Flowers are drawn at
  true size, one per flower, in ink with a wash of their colour. Kinds are listed once
  (`CLEARABLE_KINDS`) and drawn by one generic paper view, so a new kind needs a drawing and a
  list entry.
- 2026-12-21: Requested: flowers do not hold up the digging. With trees in the way they wilt and
  die during the trees' wait; with only flowers, digging starts at once; a flower the crew digs
  through mid-wilt disappears. Whether a kind holds up the digging is part of its row in the kind
  table (`blocksDigging`).

## Open questions

- Not in the original spec. Should clearing ever cost anything, or stay purely visual?
