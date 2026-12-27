---
id: nature-and-clearing
title: Nature and clearing
status: built
owner:
updated: 2026-12-27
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
    src/core/site.ts,
    src/core/config.ts,
    src/core/pathStretches.ts,
    src/view/terrainMesh.ts,
    src/view/view.ts,
    src/view/world.ts,
    src/studio/subjects.ts,
    src/core/grass.ts,
    src/core/bareGround.ts,
    src/core/soil.ts,
    src/core/pathWear.ts,
    src/view/grass.ts,
  ]
tests:
  [
    tests/nature.test.ts,
    tests/trees.test.ts,
    tests/flowers.test.ts,
    tests/game.test.ts,
    tests/mapgen.test.ts,
    tests/mapgenNature.test.ts,
    tests/clearing.test.ts,
    tests/footprint.test.ts,
    tests/clearingPreview.test.ts,
    tests/paperCutouts.test.ts,
    tests/grass.test.ts,
    tests/bareGround.test.ts,
    tests/grassField.test.ts,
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
- **How they look:** trees, wildflowers and grass are painted in the Picturesque style of
  [look-and-feel](look-and-feel.md). Their survey drawings on parchment are a separate art style
  and do not follow it.
- **Grass tufts** grow from the map seed over all the open land: thick on flat and gentle ground,
  thinning as the ground steepens, and gone where the slope is steep enough for the terrain to
  show bare soil, so a tuft always stands on green. They grow
  among the trees and wildflowers, under and beside them. They are small, low tufts of a few
  blades, in the terrain's own greens so they sit in the shader's low-to-high gradient, varied a
  little in size, lean and shade so the land does not look combed.
- For now the tufts stand still. They will sway once there is a breeze (see Out of scope).
- **Near and far:** tufts are drawn at full density near the camera and thin out with distance,
  fading rather than popping, so the land keeps 60 fps. Where they stand does not depend on the
  camera: moving it back and forth never reshuffles them.
- **Where grass does not grow:** never on the village path, a re-routed stretch of it, or the scar
  of its old line, nor on
  anything built or dug: the canal's cut and banks, the water, spoil piles, retaining walls,
  bridges and their abutments, the lock, the dock and quay, the supply and outflow canals, the
  buildings, and the map edge.
- **Grass follows the ground; it is not cleared.** Grass is not a kind of thing the works clear:
  it has no clearing state and no survey drawing. While the player aims a line it stays as it is.
  Where the works change the ground, the grass there is simply gone, when the ground changes:
  - where the crew digs, the tufts go as the cut reaches them;
  - where the masons build a wall or bridge, or a re-routed stretch of path is laid, the tufts
    under it go as it appears;
  - where a spoil pile is thrown up, the tufts under it go with it;
  - where a re-route leaves the old line, the tufts there stay gone: the scar is bare. With
    `path.scarStrength` at 0 there is no scar, and grass grows over the old line like open land.
    Grass keeps off what actually stands: a wall or bridge built before a size setting changed
    keeps its grass-free ground at the size it was built.
    Undo puts the tufts back at once, exactly as they were; redo takes them away again.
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
  cut, with the slopes of its embankments and cuttings (see [pounds](pounds.md) AC-10), and any
  bridge, with its ramps, and re-routed stretch of village path the line needs. A tree or flower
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

- [x] AC-1: Woods and flowers follow the seed and differ between seeds. (check:
      `tests/mapgenNature.test.ts` › "follows the map seed…")
- [x] AC-2: Trees are thick on slopes and hills, sparse but present on flat ground, and keep off the
      protected areas. (check: `tests/mapgenNature.test.ts` › "woodland and wildflowers" tests)
- [x] AC-3: Density settings scale the woods and flowers; zero leaves only the village trees.
      (check: `tests/mapgenNature.test.ts` › "scales with the density setting…")
- [x] AC-4: An approved line starts clearing the trees and flowers in the way together, digs only
      once the trees are down, and clears only within the canal's reach. (check: `tests/game.test.ts` › "clearing trees and flowers
      before the digging" tests)
- [x] AC-5: Chopped trees fall away from the canal. (check: `tests/game.test.ts` › "has each chopped
      tree fall away from the canal"; `tests/trees.test.ts`)
- [x] AC-6: Undo restores cleared trees and flowers and leaves others alone; redo clears again.
      (check: `tests/game.test.ts` › "puts them back when the line is undone…";
      `tests/trees.test.ts`, `tests/flowers.test.ts` › "grows back…", "comes back…")
- [x] AC-7: The dock is reachable through the woods on several seeds. (check: `tests/game.test.ts` ›
      "still lets the player dig the route to the dock through the woods, on several seeds")
- [x] AC-8: Chop and wilt durations follow the settings. (check: `tests/nature.test.ts`,
      `tests/trees.test.ts`, `tests/flowers.test.ts` › "takes as long as…")

- [x] AC-9: While surveying, exactly the trees the line would clear are drawn as paper trees in
      place of their 3D models; moving the line away, cancelling or approving restores them.
      (check: `tests/clearingPreview.test.ts` › "what the survey would fell"; `tests/trees.test.ts`
      › "TreeField: trees the survey has marked"; `tests/paperCutouts.test.ts`)
- [x] AC-10: Trees under a bridge the line needs, or on a re-routed stretch of path, are marked
      too, and are cleared with the line's other trees before digging; undo regrows them. (check:
      `tests/clearingPreview.test.ts` › "trees in the way of the path works")
- [x] AC-11: While surveying, exactly the flowers the line would clear are drawn as paper flowers,
      at their true size and with a wash of their colour, in place of their 3D models; moving the
      line away, cancelling or approving restores them. (check: `tests/clearingPreview.test.ts` ›
      "flowers the survey would clear"; `tests/flowers.test.ts` › "FlowerField: flowers the survey
      has marked"; `tests/paperCutouts.test.ts` › "flowerPaper")
- [x] AC-12: Only trees hold up the digging. A line with only flowers in the way starts digging at
      once; a flower still wilting is gone as soon as the cut reaches it; every cleared flower ends
      gone, and undo still regrows it. (check: `tests/game.test.ts` › "digs at once when only
      flowers are in the way…", "has a flower still wilting go at once…", "takes as long as…";
      `tests/clearing.test.ts` › "does not hold up the digging…", "settles only…", "has what is
      still being cleared go at once…")

- [x] AC-13: Grass tufts follow the seed, grow over the open land, under and among trees and
      flowers, and thin out as the ground steepens; none stands where the terrain shows bare soil.
      (check: `tests/grass.test.ts` › "nature-and-clearing AC-13: grass over the open land")
- [x] AC-14: No tuft stands on the village path or its scar (while `path.scarStrength` is above
      0), the canal, the water, spoil, walls, bridges, the lock, the dock and quay, the supply and
      outflow canals or the buildings. (check: `tests/bareGround.test.ts` › "seed N: no tuft on
      the path…", seeds 1 to 12, and "grows over a re-route's old line when the scar strength is
      0")
- [x] AC-15: Digging, building and a re-routed path remove the tufts under them as the ground
      changes, with no clearing state and no survey drawing; undo restores exactly the same tufts
      and redo removes them again. (check: `tests/bareGround.test.ts` › "nature-and-clearing
      AC-15: the works take the grass as the ground changes"; `tests/grassField.test.ts` › "loses
      the tufts the crew digs through, and undo brings them back")
- [x] AC-16: Tufts thin with distance from the camera, and moving the camera never changes where
      any tuft stands. (check: `tests/grass.test.ts` › "nature-and-clearing AC-16: grass thins
      with distance from the camera")
- [x] AC-17: Grass is reviewed on its studio sheet, and seen in the game on the QA playthrough.
      (check: `STUDIO=grass npm run studio:sheet`, approved by the owner; QA playthrough
      `wait-dig` screenshot, `docs/changelog/grass-tufts.jpg`)

## Tuning

`nature.treeDensity`, `flowerDensity` (both apply on a new map), `chopTime`, `wiltTime`,
`treeClear` (0.45), `flowerClear` (0.25): how near the edge of the works a tree or flower is
cleared.

Grass, in the `nature` group:

- `nature.grassDensity` (3): tufts per unit of flat ground; 0 turns grass off.
- `nature.grassSlope` (0.25): the slope at which grass starts to thin. It is gone where the
  terrain turns to bare soil (`src/core/soil.ts`), which the terrain's own soil blend decides, so
  the two always agree.
- `nature.grassSize` (0.5): a tuft's typical height.
- `nature.grassNear` (60), `nature.grassFar` (110): from the camera, where tufts start to thin
  and where the last of them has gone. Beyond `grassNear` a tuft is drawn with two blades rather
  than five. These apply at once, frame by frame.

Because grass follows the ground, none of it is stored when the land is dug: where tufts stand is
worked out from the seed, these settings and the site as it is now. Changing any of them live
re-grows the whole field at once, the same way for the same seed.

## Out of scope

- Trees or flowers as an obstacle or cost; regrowth over time.
- Grass swaying. It will sway in a later breeze system, which also sways the trees, with breezes
  that move across the map and are shaped by the land.
- Grass growing back over the canal's banks, spoil or a path's scar over time.
- Grass as a kind the works clear: no wilting, no paper drawing, no part in the survey.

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

- 2026-12-22: Requested: grass tufts everywhere on open land, fewest on steep slopes, never on
  paths; a new path takes the grass off its line; grass grows among flowers and trees. Grass has
  no death state and no survey drawing. It is a new entity, so its look is designed in the
  look-dev studio (subject `grass`) before it goes into the world. It changes
  [look-and-feel](look-and-feel.md), which said there are no individual blades.
- 2026-12-22: No grass grows on a path's scar; the scar stays bare.
- 2026-12-22: Grass stands still for now. Swaying comes with a later breeze system, which also
  sways the trees and has breezes shaped by the land; that will be its own spec.
- 2026-12-22: Grass on dug or built ground goes as the ground changes (as the cut reaches it, as
  a wall, bridge or re-routed path appears), not all at once on approval.
- 2026-12-22: After the code audit: grass thins with slope and is gone where the terrain shows
  bare soil on steep faces, rather than leaving odd tufts standing on soil.
- 2026-12-22: After the code audit: with `path.scarStrength` at 0 there is no scar, so grass grows
  back over a re-route's old line.
- 2026-12-22: Tufts thin with distance from the camera to keep 60 fps; their places never depend
  on the camera.
- 2026-12-23: In the studio, the owner asked for grass more visible from the default distance:
  tufts 0.5 tall, of broader blades with lighter tips, at 3 per square unit. Approved.
- 2026-12-23: Beyond `grassNear`, where a tuft is a few pixels, it is drawn with two blades
  rather than five, so far grass costs less (chosen by the owner). Each tile of tufts is baked
  into one mesh rather than drawn as instances: the QA's software renderer pays per instance, and
  fell from 12 to 2 fps; baked, it runs at 10. On a GPU the game holds 60 fps either way.
- 2026-12-23: Limits accepted: a tuft grows or not by the nearest height-map point (0.5 units
  apart), so its edge may stand up to 0.35 units onto what it keeps off. Retaining walls stand on
  the cut's own bank, so the grass under them goes as the crew digs, before the wall rises. (The
  arch bridges on the supply and outflow canals, whose solid abutments hid the tufts under them,
  were removed on 2026-12-23: see [village-and-people](village-and-people.md).)
- 2026-12-27: [pounds](pounds.md) (AC-10) widens the footprint to the outer edge of the works' slopes.

## Open questions

- Not in the original spec. Should clearing ever cost anything, or stay purely visual?
