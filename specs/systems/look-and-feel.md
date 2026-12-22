---
id: look-and-feel
title: Look and feel
status: draft
owner:
updated: 2026-12-20
baseline: 0.0.13-alpha
code:
  [
    src/core/clock.ts,
    src/view/materials.ts,
    src/view/terrainMesh.ts,
    src/view/sky.ts,
    src/view/shimmer.ts,
    src/view/inkTextures.ts,
    src/view/goal.ts,
    src/core/contourFade.ts,
  ]
tests:
  [
    tests/clock.test.ts,
    tests/contourFade.test.ts,
    tests/shimmer.test.ts,
    tests/goal.test.ts,
    tests/masonry.test.ts,
    tests/surveyGuide.test.ts,
  ]
---

# Look and feel

## Goal

A soft, low-poly, painterly 1700s canal-age world: warm daylight, gentle gradients, ink on
parchment for the surveyor's marks, and contour lines that teach the land's shape without words.

## Behaviour

- **Light and air:** a fixed warm sun with soft shadows and light fog toward the horizon. The
  terrain receives shadows but does not cast them on itself (no dark patches on flat ground).
- **Terrain:** grass is a shader gradient from low to high ground, with soil on dug ground. There
  are no individual blades, except the grass tufts scattered over the open land (see
  [nature-and-clearing](nature-and-clearing.md)), which take their colour from the same gradient.
- **Contour ink:** faint ink contour lines drawn in the terrain shader from the original ground,
  so the trench and spoil piles do not clutter them. They fade in quickly on camera movement or
  action, hold for about 4 seconds of stillness, then fade out over about 2 seconds. Activity during
  the fade brings them back. They can be set always on.
- **Water:** a translucent, coloured ribbon (see [water-and-lock](water-and-lock.md)).
- **Survey marks:** ink on a parchment wash, stakes and paper tags, gilt for the dock, red wax for
  the seal (see [survey](survey.md)).
- **Goal:** a tall shimmering column of light, a glow and rising sparkles mark the dock. They use
  additive light that never writes depth, and the column brightens when the survey snaps on. Once
  the canal is joined, the column goes out and a warm glow and sparkles remain.
- **Hover shimmer:** a thin, faint additive shell over hovered objects, which never changes their
  own colour or material.
- **Materials:** stone, timber and iron for the lock, bridges, quay and walls; thatch and tile for
  roofs.
- Desktop only. Target a steady 60 fps on a typical laptop.
- **Real time at any frame rate:** the game keeps real time even when frames are slow. A frame
  longer than 0.05 s runs several equal game steps of at most 0.05 s, so the water, boat and crew
  behave the same at 4 fps as at 60 fps. Time beyond half a second per frame (a hidden tab, a long
  stall) is dropped, so nothing jumps.

## Acceptance criteria

- [ ] AC-1: Contours start hidden, fade in quickly on activity, hold, then fade out, and can be set
      always on. (check: `tests/contourFade.test.ts`)
- [ ] AC-2: The terrain does not shadow itself. (check: `tests/world.test.ts` › "does not let the
      terrain cast shadows on itself…")
- [ ] AC-3: The goal column glows additively, brightens on snap, and goes out once joined. (check:
      `tests/goal.test.ts`)
- [ ] AC-4: Hover shimmer is faint, additive, and leaves the object alone. (check:
      `tests/shimmer.test.ts`)
- [ ] AC-5: Survey marks use ink and paper colours, not signal colours. (check:
      `tests/surveyGuide.test.ts` › "uses ink and paper colours, not signal colours")
- [ ] AC-6: Steady 60 fps on a mid-range laptop through a full run. (check: manual, using the FPS
      readout)
- [ ] AC-7: Screenshots of a full run are saved as evidence. (check: `npm run e2e`, saved to
      `e2e/screenshots`)
- [ ] AC-8: The game keeps real time at low frame rates, in steps of at most 0.05 s, and drops
      stalls longer than half a second. (check: `tests/clock.test.ts`)

## Tuning

`look.sunAzimuth`, `sunElevation`, `fogDensity`, `shadowSoftness`, `grassLow`, `grassHigh`,
`soil`, `waterColor`, `waterOpacity`, `pathColor` (the village path's worn earth);
`contours.interval` (1), `opacity`, `fadeIn`, `hold`, `fadeOut`, `alwaysOn`; `map.wireframe`,
`showFps`.

## Out of scope

- Advanced water shaders (original spec §13); weather; day and night.

## Open questions

- The original spec shows contours only from level 2 and makes their interval and opacity level
  data. Does that come back when levels do?
- Which browsers and laptops define the 60 fps target?
