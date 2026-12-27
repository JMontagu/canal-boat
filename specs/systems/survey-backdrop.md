---
id: survey-backdrop
title: Survey backdrop
status: adopted
owner:
updated: 2026-12-27
code:
  [
    src/core/groundShape.ts,
    src/core/surveySheet.ts,
    src/core/sheetContours.ts,
    src/view/surveySheet.ts,
    src/view/sheetInk.ts,
    src/view/modelSides.ts,
  ]
tests: [tests/surveySheet.test.ts, tests/groundShape.test.ts, tests/cameraRig.test.ts]
---

# Survey backdrop

## Goal

The map is a model of one piece of country, set on a surveyor's desk. Past its edges the desk is
the survey itself: a flat sheet of parchment drawn in the same ink as the survey. The player sees
the map as a model placed on a wider survey, with no empty space beyond it, and no 3D land to
explain.

## Behaviour

- **The map is a model.** Its top is the painted 3D land as now. Its sides are solid, like the
  cut face of a cake or a model's plinth: they drop from the edge of the land to the sheet below,
  in the earth's colour, so the map reads as a piece with a depth.
- **Everything outside the playable area is flat.** Past each edge, and round all four, the ground
  is a flat sheet of parchment, and everything on it is a 2D drawing in the game's ink-sketch style.
  No 3D models or 3D land stand beyond the map. It is drawn in survey ink on parchment, in the survey's own colours, with no height
  and no shadow of its own. Its drawings are the wider country in the survey's manner: woods as
  small ink tree marks, and, when `sheet.hills` is above 0, hills as ink hachures, placed
  from the map's seed. The contour lines, the
  path and the canals are drawn on it too, as described below.
- **The cut face is solid.** At each edge, the map's material is solid to the edge: the earth of the
  land, and the stone of the canal banks and the path's stonework. The parchment sits flat
  underneath the model, as a cake or model slice sits on its base.
- **The path and the canals carry on.** The village path and the feeder and outflow canals run on
  past the map's edges as survey drawings on the sheet: the path as the worn line it is on the map,
  and each canal as the pair of ink banks it has on the map. Each drawing meets the map's own line
  at the edge exactly, so the path and the canals seem to continue off the model. The outflow shows
  only its two ink banks, with no wash, until it is joined to the dock; the feeder shows its wash
  throughout. They are drawn only; nothing beyond the map can be walked, sailed, dug or filled.
- **The sketch follows the map's seed.** The hills, valleys, contours, canals and paths drawn on
  the sheet are the same country as the map, continued past its edges by the rules that make the
  map: the same seed, the same ground, the same routes. A hill drawn beyond the edge is the hill
  the map's own ground runs up to; a valley is the one the map's land falls into; the canals and
  the path are the lines the map was built along, carried on. The sheet is never a separate
  random picture: the same seed gives the same sketch every time, and it matches what the map
  itself would show if it were larger.
- **The outline.** A thin, subtle ink line runs round the top edge of the model where it meets
  the sheet, as a model's edge does. It is faint enough to read as a line on paper, not as a frame.
- **Nothing beyond the map is playable.** The sheet cannot be picked, dug, surveyed or cleared,
  and the survey line, when aimed off the map, is blocked as it is now.
- **Where the sheet ends.** The sheet runs out to 300 units from the map's centre, where it
  fades into the far haze. From the default camera, and when the player orbits low, the sheet's far
  edge is hidden, so no gap of empty background shows past any edge of the map.
- **The camera stays above it.** The camera never goes below the sheet, so it cannot cut through
  the parchment.
- **The sheet is never in the way.** It does not change the map's seed, its heights, its undo
  history or the way digging, the survey or the lock behave.
- **Light and shade.** The sheet is parchment in the game's own light, with no clouds drifting
  over it, so the paper and ink stay readable, as the survey's do now.

## New looks go through the studio

The sheet's drawings (the tree marks and hachures beyond the edges) and the model's side and
outline are new looks for the wider country. They go through the look-dev studio first
(`docs/process/look-dev.md`): the owner approves their sheet before they go into the world. The
count is about 60 woods clumps on a typical map (hills are off by default), drawn as flat ink, each a few marks
and no more.

## Acceptance criteria

- [x] AC-1: Past each edge of the map there is parchment, not empty background, out to 300 units
      from the map's centre; from the default camera, and when the player orbits low, the sheet's
      far edge is hidden in the haze and no gap of background shows past any edge of the map.
      (check: manual, QA playthrough screenshots at the default camera and orbiting low)
- [x] AC-2: The sides of the map are solid earth from the edge of the land down to the sheet, with
      no gap, from every view the player can reach. (check: manual, QA playthrough screenshots
      orbiting low at each edge)
- [x] AC-3: A thin ink outline runs round the top edge of the map where it meets the sheet, and it
      is faint at the default settings. (check: manual, QA playthrough screenshot; `look` outline
      opacity at its default)
- [x] AC-4: The sheet is drawn as flat ink on parchment, with no 3D land and no shadow of its own.
      (check: `tests/surveySheet.test.ts` › "is flat ink on parchment")
- [x] AC-5: The sheet and the sides cost a fixed amount per frame, at most 200 000 triangles and 12
      draw calls for all of them, on any map. (check: `tests/surveySheet.test.ts` › "stays within
      its triangle and draw-call budget")
- [x] AC-6: The sheet is built once when the map is, and does no work on a frame unless a setting
      changes. (check: `tests/surveySheet.test.ts` › "builds once and does no work per frame")
- [x] AC-7: Changing a `sheet.*` setting live re-syncs the sheet, the sides and the outline without
      regenerating the map. (check: `tests/surveySheet.test.ts` › "a changed setting re-syncs
      without a new map")
- [x] AC-8: Nothing on the sheet can be picked, dug, surveyed or cleared, and seeds 1 to 12 play
      through exactly as before. (check: `tests/surveySheet.test.ts` › "is not picked"; the fingerprint (`npm run fingerprint`) compared with `cmp`)
- [x] AC-9: The woods marks and hachured hills on the sheet are placed from the map's seed, and
      none lies on the map. (check: `tests/surveySheet.test.ts` › "places the sheet's drawings
      beyond the map on seeds 1 to 12")
- [x] AC-10: The sheet's drawings, sides and outline are approved by the owner on their studio
      sheet, before they go into the game. (check: manual, `npm run studio:sheet`; sheet approved
      by the owner and saved in `docs/studio`)
- [ ] AC-11: The whole picture from the default camera, with the sheet, is approved by the owner in
      the game. (check: manual, QA playthrough screenshots)
- [x] AC-12: The village path and the feeder and outflow canals continue past each edge of the map
      as survey drawings on the sheet, and each meets the map's own line at the edge exactly.
      (check: `tests/surveySheet.test.ts` › "carries the path and canals onto the sheet"; manual,
      QA playthrough screenshot at the edge)
- [x] AC-13: The contour lines drawn on the sheet meet the map's own contours at each edge, at the
      same heights, with no break. (check: `tests/surveySheet.test.ts` › "continues the map's
      contours past each edge")
- [x] AC-14: The hills and valleys on the sheet are a function of the map's seed: the same seed
      gives the same sketch every time, and the sketch of seed 7 is the same whether it is drawn
      before or after another map is made. (check: `tests/surveySheet.test.ts` › "is the same for
      a seed every time")
- [x] AC-15: The path and canals on the sheet are the map's own lines carried on, so their
      direction at the edge matches the map's line there. (check: `tests/surveySheet.test.ts` ›
      "carries the path and canals onto the sheet")
- [x] AC-16: The camera never goes below the lowest point of the world, the sheet, however it is
      orbited, panned or zoomed, so it never cuts through the parchment. (check:
      `tests/cameraRig.test.ts` › "never takes the camera down to the survey sheet")

## Tuning

- `sheet.extent` (how far the sheet reaches from the map's centre, in units; 300).
- `sheet.woods` (60 clumps of marks), `sheet.hills` (hachured hills; 0).
- `sheet.sideColour` (the model's cut face, as the earth's colour), `sheet.sideDepth` (how far
  below the lowest ground the sides drop to the sheet, in units; 1). The lowest ground is the lowest anywhere on the map, or
  the canal's bed.
- `sheet.outlineWidth` (0.2 units), `sheet.outlineOpacity` (0.5).

All are read when the sheet is built, so changing one live rebuilds the sheet, sides and outline
only. Nothing about the map is regenerated and nothing beyond it is stored in the map or the undo
history.

## Out of scope

- Any 3D land, woods or hills beyond the map (the alternative in `look-and-feel`, not this spec).
- Canals or water beyond the map: the feeder and outflow end at the edge, as now.
- Villages, roads, buildings, people, animals beyond the map.
- Clouds, weather, day and night over the sheet.
- Letting the camera go further out: its limits are unchanged.
- Labels, a title block, scale bars or grid references on the sheet: no on-screen text.

## Decisions

- 2026-12-27: Requested. The wider world beyond the map is a survey sheet of flat parchment
  drawings, not 3D land. The map is a model sitting on it.
- 2026-12-27: The sides are solid earth, as a cut face, so the map has a depth and no void.
- 2026-12-27: The outline is subtle, a thin line at the model's top edge, not a frame.
- 2026-12-27: Explored alongside the 3D land beyond the map (`look-and-feel`, the open PRs #90 to
  #94), not as its replacement. The two are compared before either is adopted.
- 2026-12-27: The sheet reaches out to 400 units from the map's centre, where the far haze hides
  its edge, and ends there. Its background beyond is not drawn.
- 2026-12-27: The sides are earth in the land's own colour, a cut face dropping to the sheet.
- 2026-12-27: The sheet is drawn with woods marks and hachured hills, placed from the map's seed.
- 2026-12-27: Requested. The village path and the feeder and outflow canals are drawn on the sheet
  as if they continued past the map's edges, as survey drawings only.
- 2026-12-27: The outflow canal's wash shows only once it is joined to the dock; before that, its
  two banks alone are drawn, and the feeder's wash always shows.
- 2026-12-27: The map's height formula is moved into a function that can be evaluated anywhere, so
  the sketch can continue the map's real hills and valleys past each edge. Seeds 1 to 12 stay
  identical.
- 2026-12-27: Whatever material is at an edge (earth, stone of the banks and stonework) is solid to
  the edge, as a model's cut face. The parchment sits flat underneath.
- 2026-12-27: The sheet's contours are baked once into a texture, at a coarser resolution than the
  map's, and do not fade with the map's contour ink.
- 2026-12-27: The sheet stops at 400 units from the map's centre; the sky covers its edge beyond
  that.
- 2026-12-27: Requested. The sketch beyond the map follows the seed rules: its hills, valleys,
  contours, canals and paths continue the map's own country, so they fit the game's logic.
- 2026-12-27: Requested. Anything drawn outside the playable area is a flat survey map: all of it is
  2D drawing in the game's ink-sketch style, with no 3D models.
- 2026-12-27: Requested, on approving the studio sheet. The camera must not be able to go below
  the lowest point of the world, so it cannot clip below the parchment.
- 2026-12-27: Requested, on seeing the sheet in the game. New defaults: the sheet reaches 300
  units, the model is 1 unit deep, the outline is 0.2 wide, no hachured hills are drawn, and the
  haze is lighter (`look.fogDensity` 0.003). These replace the figures in earlier decisions.

## Open questions

-
